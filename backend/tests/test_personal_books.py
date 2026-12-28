"""Offline checks for the upload switch, parsing and scoped sources."""

import json
import os
from io import BytesIO
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import Mock, patch

from fastapi import HTTPException, Response, UploadFile

from routers import books, chat, study


class UploadSwitch(IsolatedAsyncioTestCase):
    async def test_default_rejects_before_parsing(self):
        with patch.dict(os.environ):
            os.environ.pop("ENABLE_BOOK_UPLOADS", None)
            self.assertFalse(books.upload_settings(Response())["enabled"])
            request = Mock()
            with self.assertRaises(HTTPException) as error:
                await books.parse_book(request)
            self.assertEqual(error.exception.status_code, 403)
            request.form.assert_not_called()


class PersonalBooks(TestCase):
    def test_text_import_validation_and_duplicates(self):
        def upload(name, data):
            return books.parse_document(UploadFile(file=BytesIO(data), filename=name))

        for name, data, status in [
            ("bad.pdf", b"broken", 422), ("bad.txt", b"\xff", 422),
            ("blank.txt", b"   ", 422), ("bad.zip", b"text", 415),
        ]:
            with self.subTest(name=name), self.assertRaises(HTTPException) as error:
                upload(name, data)
            self.assertEqual(error.exception.status_code, status)
        with patch.object(books, "MAX_BYTES", 10), self.assertRaises(HTTPException) as error:
            upload("large.txt", b"x" * 11)
        self.assertEqual(error.exception.status_code, 413)
        data = b"River Life\nBy Lee\nChapter 1\nValleys.\nChapter 2\nDeltas."
        parsed = upload("book.txt", data)
        self.assertEqual(parsed["id"], upload("renamed.txt", data)["id"])
        self.assertEqual(parsed["title"], "River Life")
        self.assertEqual(parsed["author"], "Lee")
        self.assertEqual([c["title"] for c in parsed["chapters"]], ["Chapter 1", "Chapter 2"])
        self.assertIn("Deltas.", parsed["chapters"][1]["text"])

    def test_pdf_keeps_page_and_word_order(self):
        with books.chapter_path("intro").open("rb") as pdf:
            parsed = books.parse_document(UploadFile(file=pdf, filename="example.pdf"))
        pages = [p for chapter in parsed["chapters"] for p in chapter["pages"]]
        self.assertEqual([p["number"] for p in pages], list(range(1, len(pages) + 1)))
        self.assertGreater(pages[0]["ratio"], 0)
        self.assertTrue(any(page["words"] for page in pages))

    def test_chat_and_study_use_personal_sources_without_an_index(self):
        excerpt = chat.Excerpt(chapter_num=2, chapter_title="Rivers", content="Sediment forms a delta.",
                               page=3, word_start=7, word_end=10)
        request = chat.ChatRequest(query="What forms a delta?", excerpts=[excerpt], full_book=True)
        self.assertIsNone(chat.scoped_query_service(request))
        with patch.object(chat, "StreamingResponse", side_effect=lambda events, **_: next(events)):
            event = chat.chat(request, None, Mock())
        source = json.loads(event.splitlines()[0].removeprefix("data: "))["sources"][0]
        self.assertEqual((source["page"], source["word_start"], source["word_end"]), (3, 7, 10))
        material = study.study_material(study.StudyRequest(mode="revise", excerpts=[excerpt]), Mock())
        self.assertEqual(len(material), 3)
        self.assertTrue(all(item["content"] == excerpt.content for item in material))
        self.assertEqual(material[0]["page"], 3)
