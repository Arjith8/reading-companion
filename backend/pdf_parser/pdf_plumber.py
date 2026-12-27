import pdfplumber

from .pdf_parser import PDFParser, ParsedChapter, ParsedSection

# OSTEP font size map (from inspection):
#   20.7pt -> chapter title  (one per chapter)
#   14.3pt -> section heading (2.1, 2.2, ...)
#   10.9pt -> callout boxes  (Crux, Aside, Tip)
#    9.0pt -> body text
#
# We treat anything >= 10.5pt as a heading boundary so we capture
# both section headings and named callout boxes as section splits.
_HEADING_SIZE_THRESHOLD = 10.5

# Minimum characters a section's content must have to be worth keeping.
# Filters out empty sections caused by back-to-back headings.
_MIN_SECTION_CHARS = 80


class PDFPlumberParser(PDFParser):
    """
    PDF parser backed by pdfplumber.

    Detects section headings by font size: any text span rendered at
    >= _HEADING_SIZE_THRESHOLD points is treated as a heading boundary.
    Content between headings becomes a ParsedSection.
    """

    def parse(self, pdf_path: str, slug: str) -> ParsedChapter:
        sections: list[ParsedSection] = []

        current_heading: str | None = None
        current_lines: list[str] = []
        current_page_start: int = 1

        with pdfplumber.open(pdf_path) as pdf:
            for page in pdf.pages:
                page_num = page.page_number  # 1-based

                words = page.extract_words(
                    extra_attrs=["size"],
                    # OSTEP uses narrow inter-word gaps relative to the body font.
                    x_tolerance_ratio=0.15,
                    keep_blank_chars=False,
                    use_text_flow=True,
                )

                # Group words into lines by their top-y coordinate (rounded to
                # nearest 2px to tolerate minor baseline jitter).
                lines: dict[int, list[dict]] = {}
                for word in words:
                    key = round(word["top"] / 2) * 2
                    lines.setdefault(key, []).append(word)

                for _, line_words in sorted(lines.items()):
                    line_text = " ".join(w["text"] for w in line_words).strip()
                    if not line_text:
                        continue

                    max_size = max(w["size"] for w in line_words)
                    is_heading = max_size >= _HEADING_SIZE_THRESHOLD

                    if is_heading:
                        # Flush the current section before starting a new one
                        content = " ".join(current_lines).strip()
                        if content and len(content) >= _MIN_SECTION_CHARS:
                            sections.append(ParsedSection(
                                heading=current_heading,
                                content=content,
                                page_start=current_page_start,
                            ))
                        current_heading = line_text
                        current_lines = []
                        current_page_start = page_num
                    else:
                        current_lines.append(line_text)

        # Flush the final section
        content = " ".join(current_lines).strip()
        if content and len(content) >= _MIN_SECTION_CHARS:
            sections.append(ParsedSection(
                heading=current_heading,
                content=content,
                page_start=current_page_start,
            ))

        return ParsedChapter(slug=slug, source_path=pdf_path, sections=sections)
