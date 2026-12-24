import tiktoken

from .chunker import Chunker, ChunkRecord

# tiktoken encoding provides a stable approximation for chunk-size accounting.
# tokenizer and gives accurate-enough counts for our cap logic.
_ENCODING_NAME = "cl100k_base"

# A section under this limit becomes a single chunk as-is.
_TOKEN_CAP = 800

# Sliding window size and overlap used when a paragraph still exceeds _TOKEN_CAP.
_WINDOW_SIZE = 800
_WINDOW_OVERLAP = 100


class TextChunker(Chunker):
    """
    Hierarchical text chunker using tiktoken for token counting.

    Strategy (in order):
      1. If the whole section fits within _TOKEN_CAP → one chunk.
      2. Split on double newlines (paragraph breaks) and group paragraphs
         into chunks that stay under _TOKEN_CAP.
      3. If a single paragraph still exceeds _TOKEN_CAP, apply a sliding
         token window (_WINDOW_SIZE tokens, _WINDOW_OVERLAP overlap).
    """

    def __init__(self) -> None:
        self._enc = tiktoken.get_encoding(_ENCODING_NAME)

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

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
        raw_chunks = self._split(content)
        records: list[ChunkRecord] = []
        for i, text in enumerate(raw_chunks):
            token_count = len(self._enc.encode(text))
            records.append(ChunkRecord(
                content=text,
                part=part,
                chapter_slug=chapter_slug,
                chapter_num=chapter_num,
                chapter_title=chapter_title,
                section=section,
                chunk_index=chunk_index_start + i,
                keywords=[],
                token_count=token_count,
            ))
        return records

    # ------------------------------------------------------------------
    # Internal splitting logic
    # ------------------------------------------------------------------

    def _split(self, content: str) -> list[str]:
        """Return a list of text chunks respecting the token cap."""
        tokens = self._enc.encode(content)

        # Fast path: fits in one chunk
        if len(tokens) <= _TOKEN_CAP:
            return [content]

        # Split on paragraph breaks and group into chunks
        paragraphs = [p.strip() for p in content.split("\n\n") if p.strip()]
        chunks: list[str] = []
        buffer: list[str] = []
        buffer_tokens = 0

        for para in paragraphs:
            para_tokens = self._enc.encode(para)

            if len(para_tokens) > _TOKEN_CAP:
                # Flush current buffer first
                if buffer:
                    chunks.append("\n\n".join(buffer))
                    buffer, buffer_tokens = [], 0
                # Sliding window over the oversized paragraph
                chunks.extend(self._sliding_window(para_tokens))
                continue

            if buffer_tokens + len(para_tokens) > _TOKEN_CAP:
                # Current buffer is full — flush and start fresh
                chunks.append("\n\n".join(buffer))
                buffer, buffer_tokens = [], 0

            buffer.append(para)
            buffer_tokens += len(para_tokens)

        if buffer:
            chunks.append("\n\n".join(buffer))

        return chunks

    def _sliding_window(self, tokens: list[int]) -> list[str]:
        """Slice a token list into overlapping windows, decode each to text."""
        chunks: list[str] = []
        start = 0
        step = _WINDOW_SIZE - _WINDOW_OVERLAP

        while start < len(tokens):
            window = tokens[start : start + _WINDOW_SIZE]
            chunks.append(self._enc.decode(window))
            if start + _WINDOW_SIZE >= len(tokens):
                break
            start += step

        return chunks
