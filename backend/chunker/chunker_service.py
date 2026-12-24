from .chunker import Chunker, ChunkRecord
from pdf_parser.pdf_parser import ParsedChapter


class ChunkerService:
    """
    Orchestrates chunking of a full ParsedChapter.

    Takes a Chunker implementation at init time so the strategy can be
    swapped without changing any calling code.

    Example:
        from chunker.text_chunker import TextChunker
        from chunker.chunker_service import ChunkerService

        service = ChunkerService(chunker=TextChunker())
        records = service.chunk_chapter(
            chapter=parsed_chapter,
            chapter_num=2,
            chapter_title="Introduction to Operating Systems",
            part="intro",
        )
    """

    def __init__(self, chunker: Chunker) -> None:
        self._chunker = chunker

    def chunk_chapter(
        self,
        chapter: ParsedChapter,
        chapter_num: int,
        chapter_title: str,
        part: str,
    ) -> list[ChunkRecord]:
        """
        Chunk all sections of a ParsedChapter into a flat list of ChunkRecords.

        chunk_index is a running counter across the whole chapter so records
        can be ordered later without relying on insertion order.
        """
        all_records: list[ChunkRecord] = []
        running_index = 0

        for section in chapter.sections:
            records = self._chunker.chunk(
                content=section.content,
                part=part,
                chapter_slug=chapter.slug,
                chapter_num=chapter_num,
                chapter_title=chapter_title,
                section=section.heading,
                chunk_index_start=running_index,
            )
            all_records.extend(records)
            running_index += len(records)

        return all_records
