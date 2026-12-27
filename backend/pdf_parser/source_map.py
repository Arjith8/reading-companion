"""Resolve retrieved passages to the PDF reader's one-based pages and zero-based words.

Run python -m pdf_parser.source_map after changing the bundled PDFs or chunker.
The generated map contains only fingerprints and coordinates.
"""

import hashlib
import json
import re
from array import array
from functools import lru_cache
from pathlib import Path
from unicodedata import normalize

import pdfplumber

MAP = Path(__file__).with_name("source_map.json")


def fingerprint(content: str) -> str:
    return hashlib.sha256(content.encode()).hexdigest()[:20]


def canonical(text: str) -> str:
    # Joining normalized characters bridges hyphenation and word breaks between
    # ingestion (font-aware) and the selectable layer (geometric reading order).
    return re.sub(r"[\W_]", "", normalize("NFKC", text).casefold())


def index_chapter(pages):
    fragments = []
    positions = array("I")
    for number, words in enumerate(pages, 1):
        for index, word in enumerate(words):
            fragment = canonical(word)
            fragments.append(fragment)
            positions.extend([number << 16 | index] * len(fragment))
    return "".join(fragments), positions


def locate(index, content: str) -> list[int] | None:
    text, positions = index
    sample = canonical(content)
    if not sample:
        return None
    # Prefer the beginning. Skip running headers or formula fragments if the
    # PDF orders their glyphs differently, and reject ambiguous short matches.
    for width in (180, 70, 30, 14):
        for start in range(0, min(len(sample), 600), 12):
            anchor = sample[start:start + width]
            if len(anchor) < min(14, len(sample)):
                break
            offset = text.find(anchor)
            if offset < 0 or text.find(anchor, offset + 1) >= 0:
                continue
            page, first = divmod(positions[offset], 65536)
            end = offset + len(anchor) - 1
            while positions[end] >> 16 != page:
                end -= 1
            return [page, first, positions[end] & 65535]
    return None


@lru_cache(maxsize=1)
def bundled_sources() -> dict:
    return json.loads(MAP.read_text()) if MAP.exists() else {}


def passage_location(slug: str | None, content: str) -> dict:
    if not slug:
        return {}
    coords = bundled_sources().get(slug, {}).get(fingerprint(content))
    if not coords:
        return {}
    page, start, end = coords
    return {"page": page, "word_start": start, "word_end": end}


def build():
    from ingest import CHAPTERS, OSTEP_DIR, ChunkerService, TextChunker, PDFPlumberParser

    chunker = ChunkerService(chunker=TextChunker())
    parser = PDFPlumberParser()
    data = {}
    for stem, slug, number, title, part in CHAPTERS:
        path = Path(OSTEP_DIR, stem + ".pdf")
        parsed = parser.parse(str(path), slug)
        passages = chunker.chunk_chapter(parsed, number, title, part)
        with pdfplumber.open(path) as pdf:
            index = index_chapter(
                (w["text"] for w in page.extract_words(x_tolerance_ratio=0.15)) for page in pdf.pages
            )
        data[slug] = {}
        for passage in passages:
            target = locate(index, passage.content)
            if target:
                data[slug][fingerprint(passage.content)] = target
            else:
                print(f"Unresolved: {slug} {passage.chunk_index}", flush=True)
        print(slug, len(passages), len(data[slug]), flush=True)
    MAP.write_text(json.dumps(data, sort_keys=True, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    build()
