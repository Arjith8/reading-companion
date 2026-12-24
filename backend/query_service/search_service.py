"""Semantic retrieval over the managed Qdrant collection."""

from dataclasses import dataclass

from embedder.embedder_service import EmbedderService
from vector_store.qdrant_store import QdrantStore


@dataclass
class SearchResult:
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
    ) -> list[SearchResult]:
        result = self._embedder.embed_one(query)
        points = self._vector_store.search(
            vector=result.embedding,
            top_k=top_k,
            part=part,
            chapter_slug=chapter_slug,
        )
        return [SearchResult(**(point.payload or {}), score=point.score) for point in points]
