"""Extract a reader profile and text from a submitted book without indexing it."""

import base64
import hashlib
import os
import re
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from threading import Lock

import pdfplumber
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

router = APIRouter(prefix="/books", tags=["books"])
MAX_BYTES = 20 * 1024 * 1024
MAX_CHARS = 4_000_000
MAX_WORDS = 350_000
HEADING = re.compile(
    r"^(?:chapter|part|section)\s+(?:\d+(?:\.\d+)*|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)"
    r"(?:[.:–—-]?\s+.+|[.:])?$", re.I,
)


def is_heading(line: str) -> bool:
    return len(line) <= 140 and bool(HEADING.fullmatch(line))


def page_words(page) -> list:
    return [
        [word["text"], round(100 * word["x0"] / page.width, 3),
         round(100 * word["top"] / page.height, 3),
         round(100 * word["width"] / page.width, 3),
         round(100 * word["height"] / page.height, 3)]
        for word in page.extract_words(x_tolerance_ratio=0.15)
    ]


def read_pdf(file: UploadFile) -> tuple[str, str, str, list[dict]]:
    # Keep the original PDF page order, including blank and illustrated pages.
    with pdfplumber.open(file.file) as pdf:
        if len(pdf.pages) > 1000:
            raise HTTPException(413, "Choose a PDF with up to 1,000 pages.")
        pages = []
        length = 0
        word_count = 0
        for page in pdf.pages:
            if page.width <= 0 or page.height <= 0:
                raise HTTPException(422, "Invalid PDF page dimensions.")
            words = page_words(page)
            length += sum(len(word[0]) + 1 for word in words)
            word_count += len(words)
            if length > MAX_CHARS or word_count > MAX_WORDS:
                raise HTTPException(413, "This book is too long. Try uploading a chapter.")
            lines = []
            for word in words:
                if not lines or abs(lines[-1][0] - word[2]) > 0.6 * word[4]:
                    lines.append((word[2], []))
                lines[-1][1].append(word[0])
            pages.append({
                "number": page.page_number,
                "ratio": page.width / page.height,
                "words": words,
                "text": "\n".join(" ".join(line) for _, line in lines),
            })
            page.close()
        title = str(pdf.metadata.get("Title") or "")
        author = str(pdf.metadata.get("Author") or "")
        subject = str(pdf.metadata.get("Subject") or "")
        return title, author, subject, pages


def clean(text: str) -> str:
    return " ".join(text.split())


def describe(text: str, filename: str, title="", author="", subject="") -> dict:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        raise HTTPException(422, "No readable text found. Choose a text-based PDF or TXT file.")

    title = clean(title)
    first = next((line for line in lines if not line.isdigit()), "")
    generic = {"", "untitled", "book", "document", "untitled document"}
    if title.lower() in generic or title.lower().endswith((".dvi", ".docx", ".pdf")):
        if first and len(first) <= 140 and not is_heading(first) and not first.endswith((".", "!", "?")):
            title = first.lstrip("# ").strip()
        else:
            title = clean(re.sub(r"[_-]+", " ", Path(filename).stem))
    title = title[:200] or "Untitled book"
    author = clean(author)[:120]
    if not author:
        byline = next((line for line in lines[:4] if line.lower().startswith("by ")), "")
        author = clean(byline[3:])[:120]

    chapters = []
    heading = title
    current = []
    for line in lines:
        if not current and not chapters and line.lstrip("# ") in (title, author, f"By {author}", f"by {author}"):
            continue
        if is_heading(line):
            if current:
                if len(chapters) >= 500:
                    raise HTTPException(413, "Choose a book with up to 500 chapters.")
                chapters.append({"title": heading, "text": "\n".join(current)})
            heading = line
            current = []
        current.append(line)
    if current:
        chapters.append({"title": heading, "text": "\n".join(current)})

    if not chapters:
        chapters.append({"title": title, "text": text.strip()})

    description = clean(subject)
    if not description:
        opening = clean(chapters[0]["text"][:500])
        description = re.split(r"(?<=[.!?])\s", opening, maxsplit=1)[0]
    if len(description) > 180:
        description = description[:177].rsplit(" ", 1)[0] + "…"
    return {
        "title": title,
        "author": author,
        "description": description or f"Explore {title} one section at a time.",
        "chapters": chapters,
    }


_parse_lock = Lock()


@router.get("/uploads")
def upload_settings(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"enabled": os.getenv("ENABLE_BOOK_UPLOADS") == "true"}


@router.post("/parse")
async def parse_book(request: Request):
    if os.getenv("ENABLE_BOOK_UPLOADS") != "true":
        raise HTTPException(403, "Adding books is currently disabled.")
    # Leave room for multipart headers. The actual file size is checked separately.
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > MAX_BYTES + 65536:
        raise HTTPException(413, "Choose a file up to 20 MB.")
    if not _parse_lock.acquire(blocking=False):
        raise HTTPException(429, "Another book is being processed. Try again shortly.")
    try:
        # Reject disabled and busy requests before buffering a multipart body.
        async with request.form(max_files=1, max_fields=0) as form:
            file = form.get("file")
            if not isinstance(file, UploadFile):
                raise HTTPException(422, "Choose a PDF or TXT file.")
            # Keep large page-coordinate responses off the event loop and under the lock.
            return await run_in_threadpool(lambda: JSONResponse(parse_document(file)))
    finally:
        _parse_lock.release()


def parse_document(file: UploadFile):
    filename = file.filename or ""
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".txt"}:
        raise HTTPException(415, "Choose a PDF or TXT file.")
    if file.size is not None and file.size > MAX_BYTES:
        raise HTTPException(413, "Choose a file up to 20 MB.")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose a file up to 20 MB.")
    if suffix == ".pdf":
        file.file.seek(0)
        try:
            title, author, subject, pages = read_pdf(file)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(422, "Could not read this PDF. Try an unlocked, text-based PDF.") from exc
        text = "\n".join(page["text"] for page in pages)
        book = describe(text, filename, title, author, subject)
        # Split at page boundaries so references and selections stay stable.
        chapters = []
        for page in pages:
            lines = page.pop("text").splitlines()
            heading = next((line for line in lines[:3] if is_heading(line)), None)
            if not chapters or (heading and heading != chapters[-1]["title"]):
                chapters.append({"title": heading or book["title"], "pages": []})
            chapters[-1]["pages"].append(page)
        book["chapters"] = chapters
    else:
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(422, "Save the text file as UTF-8 and try again.") from exc
        if "\x00" in text:
            raise HTTPException(422, "Choose a plain UTF-8 text file.")
        if len(text) > MAX_CHARS:
            raise HTTPException(413, "This book is too long. Try uploading a chapter.")
        book = describe(text, filename)
    if len(book["chapters"]) > 500:
        raise HTTPException(413, "Choose a book with up to 500 chapters.")
    return {"id": hashlib.sha256(data).hexdigest(), **book}


# Only serve the bundled documents. No user-supplied paths reach the filesystem.
PDFS = {path.stem: path for path in (Path(__file__).resolve().parents[1] / "ostep").glob("*/*.pdf")}
_render_lock = Lock()  # PDFium's renderer must run on a single thread at a time.


def chapter_path(slug: str) -> Path:
    path = PDFS.get(slug)
    if not path:
        raise HTTPException(404, "This chapter is unavailable.")
    return path


@router.get("/ostep/{slug}")
def chapter_info(slug: str):
    with pdfplumber.open(chapter_path(slug)) as pdf:
        first = pdf.pages[0]
        return {"pages": len(pdf.pages), "ratio": first.width / first.height}


@lru_cache(maxsize=48)
def render_page(path: Path, number: int) -> dict:
    with pdfplumber.open(path, pages=[number]) as pdf:
        if not pdf.pages:
            raise HTTPException(404, "Page not found.")
        page = pdf.pages[0]
        with _render_lock:
            image = page.to_image(resolution=180).original
        buffer = BytesIO()
        image.save(buffer, format="WEBP", quality=89)
        # Positions in percentages keep the selectable layer aligned at any zoom.
        words = page_words(page)
        return {"image": base64.b64encode(buffer.getvalue()).decode("ascii"), "words": words}


@router.get("/ostep/{slug}/pages/{number}")
def chapter_page(slug: str, number: int, response: Response):
    if not 1 <= number <= 1000:
        raise HTTPException(404, "Page not found.")
    response.headers["Cache-Control"] = "private, max-age=86400"
    return render_page(chapter_path(slug), number)
