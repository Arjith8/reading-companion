"""Reader permission decisions, provider contracts and storage-lab regressions."""

import json
import os
from unittest import TestCase, skipUnless
from unittest.mock import Mock, patch

from fastapi import HTTPException, Response

from routers import chat, reader, voice
from query_service.lexical import BM25, fuse


# Original short examples. The live check never sends indexed book passages.
HISTORIES = [
    ("Which process gets zero from fork?", "The child sees zero and the parent gets the new PID.", True),
    ("How can a scheduler prevent starvation?", "Periodically promote every job to the highest priority queue to prevent starvation.", True),
    ("How can the TLB distinguish equal virtual addresses?", "The TLB key pairs a virtual page with a process address-space identifier.", True),
    ("Why recheck after a condition wait?", "Another waiter may consume the resource before this thread reacquires the lock.", True),
    ("What copying work does DMA save?", "The controller moves bytes between the device and RAM instead of the CPU copying each one.", True),
    ("Contrast deleting the target of a symbolic and hard link.", "A symbolic link to a removed path dangles. A hard link still names the inode.", True),
    ("How do RAID 0 and RAID 1 protect data?", "RAID 0 stripes data without redundancy. RAID 1 mirrors each block on another disk.", True),
    ("What state does NFS avoid and what does an AFS callback promise?", "NFS keeps no per-client open file state. AFS callbacks notify clients when cached files change.", True),
    ("How does RAID 5 avoid a fixed parity disk?", "RAID 1 duplicates writes.", False),
    ("How do ticket and turn counters order a ticket lock?", "Lottery scheduling allocates tickets to jobs. A random draw selects a job.", False),
    ("What POSIX call waits for a worker to finish?", "A process starts a child with fork.", False),
    ("Which transactions can be replayed after a crash?", "A disk arm seeks between tracks.", False),
    ("How do RAID 0 and RAID 1 protect data?", "A disk stores bytes in sectors.", False),
    ("What state does NFS avoid and what does an AFS callback promise?", "NFS keeps no per-client open file state.", False),
    ("How do I force pending file changes to disk?", "", False),
    ("What does fork return?", "", False),
]


class ReaderTests(TestCase):
    @skipUnless(os.getenv("RUN_PRISM_EXAMPLES") == "1", "Live synthetic permission check")
    def test_prism_on_original_examples(self):
        for question, context, expected in HISTORIES:
            with self.subTest(question=question, expected=expected):
                self.assertEqual(bool(context) and chat._supported(chat.get_chat_llm(), question, context), expected)

    @patch.object(reader, "get_chat_llm")
    def test_paper_help_is_scoped_to_one_passage(self, provider):
        passage = "The river flooded its banks."
        question = "What happened to the river?"
        provider.return_value.request.return_value = {
            "choices": [{"message": {"content": "It overflowed."}}],
        }
        result = reader.explain_paper(reader.PaperHelp(passage=passage, question=question))
        self.assertEqual(result["answer"], "It overflowed.")
        messages = provider.return_value.request.call_args.args[0]["messages"]
        self.assertEqual(json.loads(messages[1]["content"]), {"passage": passage, "question": question})
        with self.assertRaises(HTTPException):
            reader.explain_paper(reader.PaperHelp(passage="  "))
        provider.return_value.request.assert_called_once()

    @patch.dict("os.environ", SARVAM_API_KEY="test", SARVAM_GATE="prism")
    @patch("routers.chat.httpx.post")
    def test_prism_rejects_uncertainty_and_malformed_responses(self, post):
        for score, expected in [(0.01, False), (0.55, False), ("yes", False), (True, False), (0.95, True)]:
            post.return_value.json.return_value = {"answers": {"supported": {"noul": score}}}
            self.assertEqual(chat._supported(Mock(), "Why?", "Some text"), expected)
        post.return_value.json.return_value = {}
        self.assertFalse(chat._supported(Mock(), "Why?", "Some text"))

    def test_review_requires_a_real_quote_even_for_high_confidence_language(self):
        llm = Mock()
        for quote, expected in [("A different passage", False), ("A file has two names", True)]:
            llm.request.return_value = {"choices": [{"message": {
                "content": '```json\n{"complete":true,"evidence":["' + quote + '"]}\n```',
            }}]}
            self.assertEqual(chat._quoted_support(llm, "What is a link?", "A file has two names"), expected)

    def test_both_rankings_share_filters(self):
        passages = {
            slug: dict(chapter_title=slug, chapter_slug=slug, chapter_num=1, section=None,
                       content="state callback", part=part, chunk_index=1)
            for slug, part in [("a", "one"), ("b", "two")]
        }
        index = BM25(passages)
        self.assertFalse(index.run("state", 5, [], None).results)
        self.assertFalse(index.run("state", 5, ["a"], "b").results)
        self.assertFalse(index.run("state", 5, ["a"], None, "two").results)
        hits = index.run("state", 5, ["a"], "a", "one").results
        self.assertEqual([item.chapter_slug for item in fuse([hits, hits], 5)], ["a"])

    @patch("routers.reader.translate_text")
    def test_translation_preserves_literals(self, translate):
        translate.side_effect = lambda source, _: source.replace("Disk", "डिस्क")
        output = reader.translate(reader.Translation(text="Disk RAID 1 fork() `foo`", target="hi-IN"))
        self.assertEqual(output["text"], "डिस्क RAID 1 fork() `foo`")
        translate.assert_called_once()
        translate.side_effect = None
        translate.return_value = "missing terms"
        with self.assertRaises(HTTPException):
            reader.translate(reader.Translation(text="Disk RAID 1", target="hi-IN"))

    def test_scan_and_citation(self):
        blocks = reader.scan()["blocks"]
        table = next(i for i, block in enumerate(blocks) if block["kind"] == "table")
        self.assertIn("RAID 5", blocks[table]["text"])
        with patch.object(reader, "get_chat_llm") as llm:
            llm.return_value.request.return_value = {"choices": [{"message": {"content": "RAID 0"}}]}
            result = reader.ask_scan(reader.ScanQuestion(block=table, question="Fastest?"))
            self.assertEqual(result["block"], table)
            self.assertNotIn("Four identical", str(llm.return_value.request.call_args))
            with self.assertRaises(HTTPException):
                reader.ask_scan(reader.ScanQuestion(block=len(blocks), question="Which?"))

    @patch("routers.chat.get_query_service")
    def test_voice_needs_consent_without_history(self, search):
        self.assertIsNone(voice._answer_and_speak("Question", "", "en-IN", []))
        search.assert_not_called()

    @patch.dict("os.environ", SARVAM_VOICE_KEY="test", SARVAM_VOICE_ORG_ID="org",
                SARVAM_VOICE_WORKSPACE_ID="space", SARVAM_VOICE_APP_ID="app")
    @patch("routers.reader.httpx.get")
    def test_sdk_proxy_is_limited_to_deployed_agent(self, get):
        with self.assertRaises(HTTPException):
            reader.agent_url("org", "space", "other", Response())
        get.assert_not_called()
        get.return_value.json.return_value = {"url": "wss://example.org", "reference_id": "ref"}
        response = Response()
        self.assertEqual(reader.agent_url("org", "space", "app", response)["reference_id"], "ref")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
