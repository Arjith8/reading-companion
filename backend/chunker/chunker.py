from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from pdf_parser.pdf_parser import ParsedChapter


@dataclass
class ChunkRecord:
    """A single chunk ready for embedding and insertion into postgres."""
    content: str
    part: str
    chapter_slug: str
    chapter_num: int
    chapter_title: str
    section: str | None
    chunk_index: int        # position within the chapter, 0-based
    keywords: list[str]     # empty at chunk time; filled by LLM during ingestion
    token_count: int
    # embedding is not here — added by the embedder


class Chunker(ABC):
    """
    Abstract base class for chunking strategies.

    Receives a single section's text and metadata, returns one or more
    ChunkRecords. The ChunkerService is responsible for passing metadata
    and assembling the final flat list.
    """

    @abstractmethod
    def chunk(
        self,
        content: str,
        part: str,
        chapter_slug: str,
        chapter_num: int,
        chapter_title: str,
        section: str | None,
        chunk_index_start: int,
    ) -> list[ChunkRecord]:
        """
        Split content into one or more ChunkRecords.

        Args:
            content:           Raw text of the section.
            part:              Book part ('virtualization', 'concurrency', etc.)
            chapter_slug:      e.g. 'cpu-sched-mlfq'
            chapter_num:       Global chapter number for ordering.
            chapter_title:     Human-readable chapter title.
            section:           Section heading, or None for pre-heading content.
            chunk_index_start: The chunk_index to start counting from for this
                               section (caller tracks the running counter).

        Returns:
            List of ChunkRecords, chunk_index assigned sequentially from
            chunk_index_start.
        """
        ...
