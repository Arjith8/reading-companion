import os

from .pdf_parser import PDFParser, ParsedChapter


class PDFService:
    """
    High-level service for parsing PDF files.

    Takes a PDFParser implementation at init time so the backend can be
    swapped without changing any calling code.

    Example:
        from pdf_parser.pdf_plumber import PDFPlumberParser
        from pdf_parser.pdf_service import PDFService

        service = PDFService(parser=PDFPlumberParser())
        chapter = service.parse_file("ostep/intro/intro.pdf", slug="intro")
    """

    def __init__(self, parser: PDFParser) -> None:
        self._parser = parser

    def parse_file(self, pdf_path: str, slug: str) -> ParsedChapter:
        """Parse a single PDF file and return its chapter."""
        if not os.path.isfile(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")
        return self._parser.parse(pdf_path, slug)

    def parse_directory(
        self,
        directory: str,
        slug_map: dict[str, str],
    ) -> list[ParsedChapter]:
        """
        Parse every PDF in a directory whose filename (without .pdf) is in slug_map.

        Args:
            directory: Path to folder containing PDFs.
            slug_map:  Mapping of filename stem -> slug,
                       e.g. {"intro": "intro", "cpu-sched": "cpu-sched"}.

        Returns:
            List of ParsedChapter, one per matched file, in slug_map insertion order.
        """
        chapters = []
        for stem, slug in slug_map.items():
            pdf_path = os.path.join(directory, f"{stem}.pdf")
            chapters.append(self.parse_file(pdf_path, slug))
        return chapters
