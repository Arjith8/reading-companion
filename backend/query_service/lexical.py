"""Small in-memory BM25 baseline over the same indexed passage text."""

import re
from collections import Counter, defaultdict
from heapq import nlargest
from math import log

from query_service.query_service import QueryResult
from query_service.search_service import SearchResult


def terms(text: str) -> list[str]:
    return re.findall(r"\w+", text.casefold())


class BM25:
    def __init__(self, passages: dict[str, dict]):
        self.passages = passages
        postings = defaultdict(list)
        lengths = {}
        for key, passage in passages.items():
            tokens = terms(passage["content"])
            lengths[key] = len(tokens)
            for token, count in Counter(tokens).items():
                postings[token].append((key, count))

        size = len(passages)
        average = (sum(lengths.values()) / size or 1) if size else 1
        self.weights = {}
        for token, entries in postings.items():
            idf = log(1 + (size - len(entries) + 0.5) / (len(entries) + 0.5))
            self.weights[token] = [
                (key, idf * count * 2.5 / (count + 1.5 * (0.25 + 0.75 * lengths[key] / average)))
                for key, count in entries
            ]

    def run(self, query: str, top_k: int, allowed_chapters: list[str] | None,
            chapter_slug: str | None, part: str | None = None) -> QueryResult:
        scores = Counter()
        for token in terms(query):
            for key, weight in self.weights.get(token, []):
                slug = self.passages[key]["chapter_slug"]
                if allowed_chapters is not None and slug not in allowed_chapters:
                    continue
                if chapter_slug and chapter_slug != slug:
                    continue
                if part and self.passages[key]["part"] != part:
                    continue
                scores[key] += weight
        ranked = nlargest(top_k, scores, key=lambda key: (scores[key], key))
        return QueryResult(rephrased_query=query, results=[
            SearchResult.model_validate({**self.passages[key], "score": scores[key]})
            for key in ranked
        ])


def fuse(rankings: list[list[SearchResult]], limit: int) -> list[SearchResult]:
    """Reciprocal rank fusion. Cosine and BM25 scores have different scales."""
    scores = Counter()
    items = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking, 1):
            key = (item.chapter_slug, item.chunk_index)
            scores[key] += 1 / (60 + rank)
            items[key] = item
    return [items[key].model_copy(update={"score": score}) for key, score in scores.most_common(limit)]


def snapshot(store) -> dict[str, dict]:
    corpus = {}
    offset = None
    while True:
        batch, offset = store.client.scroll(
            collection_name=store.collection, offset=offset, limit=128,
            with_payload=True, with_vectors=False,
        )
        for point in batch:
            payload = point.payload
            key = f"{payload['chapter_slug']}:{payload['chunk_index']}"
            if key in corpus:
                raise ValueError(f"Duplicate passage {key}")
            corpus[key] = payload
        if offset is None:
            return corpus
