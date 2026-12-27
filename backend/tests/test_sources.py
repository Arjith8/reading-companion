"""Citations point into the same word layer used for reader selections."""

from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from pdf_parser.source_map import fingerprint, index_chapter, locate, passage_location
from routers import chat


class SourceTests(TestCase):
    def test_second_page_and_hyphenated_words(self):
        pages = [["Header"], ["A", "Data-", "base", "systems", "store", "ordered", "records."]]
        passage = "Database systems store ordered records."
        target = locate(index_chapter(pages), passage)
        self.assertEqual(target, [2, 1, 6])
        with patch("pdf_parser.source_map.bundled_sources", return_value={
            "data": {fingerprint(passage): target},
        }):
            self.assertEqual(passage_location("data", passage),
                             {"page": 2, "word_start": 1, "word_end": 6})
            self.assertEqual(passage_location("data", "Revised passage"), {})
            self.assertEqual(passage_location("other", passage), {})

    def test_ambiguous_source_is_not_guessed(self):
        same = ["An", "identical", "repeated", "sentence"]
        self.assertIsNone(locate(index_chapter([same, same]), " ".join(same)))

    def test_references_have_stable_order(self):
        results = [SimpleNamespace(chapter_num=i, chapter_title="Lab", section=None, content="Fact")
                   for i in (4, 9)]
        context = chat._build_context(results)
        self.assertIn("[1] [Ch. 4", context)
        self.assertIn("[2] [Ch. 9", context)
