"""Offline regression checks for chapter scopes, consent and practice selection."""

import json
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from routers import chat, study
from vector_store.qdrant_store import QdrantStore


@patch.dict("os.environ", SARVAM_GATE="chat")
class ChatScopeTests(TestCase):
    def setUp(self):
        self.search = Mock()
        self.llm = Mock()

    def ask(self, **scope):
        body = chat.ChatRequest(query="Explain scheduling", **scope)
        # Consume the first event before any answer can be streamed.
        with patch.object(chat, "StreamingResponse", side_effect=lambda events, **_: next(events)):
            first = chat.chat(body, self.search, self.llm)
        return json.loads(first.splitlines()[0].removeprefix("data: "))

    def test_empty_or_unread_focus_never_runs_search(self):
        for scope in ({}, {"completed_chapters": ["cpu-intro"], "chapter_slug": "file-raid"}):
            self.assertEqual(self.ask(**scope)["type"], "permission_required")
        self.search.run.assert_not_called()
        self.llm.request.assert_not_called()

    def test_approval_is_scoped_to_one_question(self):
        read = SimpleNamespace(
            chapter_slug="cpu-intro", chapter_num=4, chapter_title="Processes",
            content="Read material", section=None, score=0.7,
        )
        unread = SimpleNamespace(
            chapter_slug="file-raid", chapter_num=38, chapter_title="RAID",
            content="Unread material", section=None, score=0.95,
        )
        self.search.run.return_value = SimpleNamespace(results=[unread, read], rephrased_query="scheduling")
        self.llm.request.return_value = {"choices": [{"message": {"content": "NO"}}]}
        scope = {"completed_chapters": ["cpu-intro"], "chapter_slug": "cpu-intro"}
        with patch.object(chat, "_stream_sarvam", return_value=iter([])) as stream:
            self.assertEqual(self.ask(**scope)["type"], "permission_required")
            self.assertEqual(self.search.run.call_args.kwargs["allowed_chapters"], ["cpu-intro"])
            self.assertNotIn(unread.content, str(self.llm.request.call_args))
            stream.assert_not_called()

            answer = self.ask(**scope, full_book=True)
            self.assertIsNone(self.search.run.call_args.kwargs["allowed_chapters"])
            self.assertIsNone(self.search.run.call_args.kwargs["chapter_slug"])
            self.assertEqual(answer["scope"], "book")
            self.assertEqual(len(answer["sources"]), 2)
            self.assertEqual(self.ask(**scope)["type"], "permission_required")

            self.llm.request.return_value = {"choices": [{"message": {"content": "YES"}}]}
            scoped = self.ask(**scope)
            self.assertEqual(scoped["scope"], "completed")
            self.assertEqual([item["chapter_slug"] for item in scoped["sources"]], ["cpu-intro"])

    def test_empty_allow_list_is_not_an_unfiltered_vector_search(self):
        store = object.__new__(QdrantStore)
        store.client = Mock()
        store.collection = "test"
        self.assertEqual(store.search([0.0], 5, allowed_chapters=[]), [])
        store.client.query_points.assert_not_called()
        store.search([0.0], 5, allowed_chapters=["one", "two"])
        query_filter = store.client.query_points.call_args.kwargs["query_filter"]
        self.assertEqual(query_filter.must[0].key, "chapter_slug")
        self.assertEqual(query_filter.must[0].match.any, ["one", "two"])


class PracticeTests(TestCase):
    def test_weighting_and_non_lesson_exclusions(self):
        chapters = [
            {"slug": "cpu-intro", "finished_at": 50},
            {"slug": "vm-api", "finished_at": 200},
            {"slug": "cpu-api", "finished_at": 200},
            {"slug": "file-intro", "finished_at": 500},
            {"slug": "intro"}, {"slug": "preface"}, {"slug": "dialogue-vm"},
            {"slug": "file-dialogue"}, {"slug": "toc"}, {"slug": "appendix-a"},
        ]
        quiz = study.study_weights(study.StudyRequest(mode="quiz", completed=chapters))
        revise = study.study_weights(study.StudyRequest(mode="revise", completed=chapters))
        self.assertEqual(quiz, {"cpu-intro": 1, "vm-api": 2, "cpu-api": 2, "file-intro": 3})
        self.assertEqual(revise, {"cpu-intro": 3, "vm-api": 2, "cpu-api": 2, "file-intro": 1})

    def test_practice_never_broadens_its_scope(self):
        store = Mock()
        store.chapter_passages.return_value = [
            {"chapter_slug": "other", "content": "Unrelated " * 50},
            {"chapter_slug": "cpu-api", "content": "A finished chapter. " * 30},
        ]
        for mode in ("quiz", "revise"):
            with self.assertRaisesRegex(study.HTTPException, "chapter"):
                study.study_material(study.StudyRequest(mode=mode), store)
            request = study.StudyRequest(mode=mode, completed=[{"slug": "cpu-api"}])
            items = study.study_material(request, store)
            self.assertEqual([item["chapter_slug"] for item in items], ["cpu-api"] * 3)
        self.assertEqual(store.chapter_passages.call_count, 2)
