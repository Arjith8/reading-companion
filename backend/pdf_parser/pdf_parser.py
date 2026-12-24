from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class ParsedSection:
    """A section extracted from a PDF chapter."""
    heading: str | None   # section heading, None for content before first heading
    content: str          # raw text of the section
    page_start: int       # 1-based page number where this section begins


@dataclass
class ParsedChapter:
    """All sections extracted from a single PDF file."""
    slug: str             # e.g. 'intro'
    source_path: str      # absolute path to the PDF
    sections: list[ParsedSection]


class PDFParser(ABC):
    """
    Abstract base class for PDF parsers.

    Implement this interface to swap in a different parsing backend
    (e.g. pdfplumber, pymupdf, pdfminer) without touching any other code.
    """

    @abstractmethod
    def parse(self, pdf_path: str, slug: str) -> ParsedChapter:
        """
        Parse a PDF file into a ParsedChapter containing its sections.

        Args:
            pdf_path: Absolute path to the PDF file.
            slug:     Short identifier for this chapter (e.g. 'cpu-sched-mlfq').

        Returns:
            A ParsedChapter with one ParsedSection per detected section.
        """
        ...
