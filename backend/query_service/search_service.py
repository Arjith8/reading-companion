"""Semantic retrieval over the managed Qdrant collection."""

from functools import lru_cache

from pydantic import BaseModel

from embedder.embedder_service import EmbedderService
from vector_store.qdrant_store import QdrantStore


class SearchResult(BaseModel):
    content: str
    chapter_title: str
    chapter_slug: str
    chapter_num: int
    section: str | None
    part: str
    chunk_index: int
    score: float


class SearchService:
    def __init__(self, embedder: EmbedderService, vector_store: QdrantStore) -> None:
        self._embedder = embedder
        self._vector_store = vector_store

    def search(
        self,
        query: str,
        top_k: int = 5,
        part: str | None = None,
        chapter_slug: str | None = None,
        allowed_chapters: list[str] | None = None,
    ) -> list[SearchResult]:
        result = self._embedder.embed_one(query)
        points = self._vector_store.search(
            vector=result.embedding,
            top_k=top_k,
            part=part,
            chapter_slug=chapter_slug,
            allowed_chapters=allowed_chapters,
        )
        # Indexed passages carry additional ingestion metadata, including keywords
        # and token counts. Validate only the fields used by the answer pipeline.
        return [SearchResult.model_validate({**(point.payload or {}), "score": point.score}) for point in points]


@lru_cache(maxsize=1)
def lexical_index():
    # The bundled book index is immutable for the lifetime of the server.
    from .lexical import BM25, snapshot

    store = QdrantStore(ensure=False)
    try:
        return BM25(snapshot(store))
    finally:
        store.client.close()
