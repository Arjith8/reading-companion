"""Exercise both real rankers and the chat search boundary without cloud calls."""

from itertools import product
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from qdrant_client import QdrantClient, models

from query_service.lexical import BM25, fuse, snapshot
from query_service.query_service import QueryService
from query_service.search_service import SearchService
from routers.chat import ChatRequest, search_book
from vector_store.qdrant_store import QdrantStore


class HybridTests(TestCase):
    @classmethod
    def setUpClass(cls):
        # Chunk offsets repeat across chapters. The top vector
        # match is deliberately outside the reader's normal scope.
        client = QdrantClient(":memory:")
        cls.addClassCleanup(client.close)
        store = object.__new__(QdrantStore)
        store.client = client
        store.collection = "fixture"
        client.create_collection(store.collection, vectors_config=models.VectorParams(
            size=2, distance=models.Distance.COSINE,
        ))
        points = []
        for number, (slug, part, topic) in enumerate([
            ("cpu", "virtual", "scheduler"), ("memory", "virtual", "paging"),
            ("locks", "concurrent", "spinlocks"), ("hidden", "concurrent", "unread"),
        ], 1):
            for index in range(6):
                payload = dict(chapter_slug=slug, part=part, chapter_num=number,
                               chapter_title=topic, section=None, chunk_index=index,
                               content=f"threads {topic} example {index}")
                points.append(models.PointStruct(
                    id=len(points), payload=payload, vector=[1.0, (4 - number) + index / 10],
                ))
        client.upsert(store.collection, points)
        cls.corpus = snapshot(store)
        cls.lexical = BM25(cls.corpus)
        cls.store = store

    def setUp(self):
        self.embedder = Mock()
        self.embedder.embed_one.return_value = SimpleNamespace(embedding=[1.0, 0.0])
        self.service = QueryService(Mock(), SearchService(self.embedder, self.store))
        index = patch("query_service.search_service.lexical_index", return_value=self.lexical)
        index.start()
        self.addCleanup(index.stop)

    def test_filter_intersection_at_multiple_depths_and_clause_counts(self):
        queries = [
            "threads",
            "scheduler and how do spinlocks work?",
            "paging AND what is a scheduler BUT why use spinlocks?",
            "unread and how do threads work and why paging and what is a scheduler?",
        ]
        for query, limit, allowed, focus, part in product(
            queries, [1, 2, 5, 10], [None, [], ["cpu"], ["cpu", "memory", "locks"]],
            [None, "cpu", "hidden"], [None, "virtual", "concurrent"],
        ):
            with self.subTest(query=query, limit=limit, allowed=allowed, focus=focus, part=part):
                expected = {
                    key for key, item in self.corpus.items()
                    if (allowed is None or item["chapter_slug"] in allowed)
                    and (focus is None or item["chapter_slug"] == focus)
                    and (part is None or item["part"] == part)
                }
                result = self.service.run(query, top_k=limit, allowed_chapters=allowed,
                                          chapter_slug=focus, part=part, hybrid=True)
                ids = {(r.chapter_slug, r.chunk_index) for r in result.results}
                self.assertEqual(len(ids), len(result.results))
                self.assertEqual(len(ids), min(limit, len(expected)))
                self.assertTrue(all(f"{slug}:{index}" in expected for slug, index in ids))

    def test_each_explicit_clause_contributes_before_the_cutoff(self):
        for query, topics in [
            ("scheduler and how does paging work?", {"cpu", "memory"}),
            ("scheduler and why use paging but what are spinlocks?", {"cpu", "memory", "locks"}),
        ]:
            with self.subTest(query=query):
                result = self.service.run(query, hybrid=True)
                self.assertTrue(topics <= {r.chapter_slug for r in result.results})

    def test_alternating_scope_on_the_same_service(self):
        for _ in range(5):
            for scope, expected in [
                ({"completed_chapters": ["cpu"]}, {"cpu"}),
                ({"full_book": True, "chapter_slug": "cpu"}, {"hidden", "locks", "memory", "cpu"}),
                ({"completed_chapters": ["memory", "locks"], "part": "virtual"}, {"memory"}),
                ({"completed_chapters": ["cpu"], "chapter_slug": "hidden"}, set()),
                ({"completed_chapters": []}, set()),
            ]:
                self.embedder.reset_mock()
                result = search_book(ChatRequest(query="threads", **scope), self.service)
                if not expected:
                    self.assertIsNone(result)
                    self.embedder.embed_one.assert_not_called()
                else:
                    slugs = {item.chapter_slug for item in result.results}
                    self.assertTrue(slugs and slugs <= expected)
                    if scope.get("full_book"):
                        self.assertIn("hidden", slugs)

    def test_fusion_rewards_agreement_and_preserves_equal_offsets_across_chapters(self):
        first, second, third = self.lexical.run("threads", 3, None, None).results
        other = first.model_copy(update={"chapter_slug": "other"})
        merged = fuse([[first, second], [third, second, other]], 5)
        self.assertEqual(merged[0].chunk_index, second.chunk_index)
        self.assertEqual(len(merged), 4)
        self.assertAlmostEqual(merged[0].score, 2 / 62)
        self.assertEqual(fuse([[], []], 5), [])

    def test_lexical_search_handles_empty_and_punctuated_queries(self):
        for text in ["", "?!", "   ", "🧵"]:
            self.assertEqual(self.lexical.run(text, 5, None, None).results, [])
        self.assertEqual(BM25({}).run("paging", 5, None, None).results, [])
        self.assertEqual(self.lexical.run("PAGING?!", 5, None, None).results,
                         self.lexical.run("paging", 5, None, None).results)
