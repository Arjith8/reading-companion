import os
from uuid import NAMESPACE_URL, uuid5

from qdrant_client import QdrantClient, models

from chunker.chunker import ChunkRecord

VECTOR_SIZE = 768
DEFAULT_COLLECTION = "reading-companion"


class QdrantStore:
    """Managed vector storage and cosine retrieval for book chunks."""

    def __init__(self, *, ensure: bool = True) -> None:
        url = os.environ.get("QDRANT_URL")
        if not url:
            raise EnvironmentError("QDRANT_URL is not set")
        self.collection = os.environ.get("QDRANT_COLLECTION", DEFAULT_COLLECTION)
        self.client = QdrantClient(url=url, api_key=os.environ.get("QDRANT_API_KEY"))
        if ensure:
            self.ensure_collection()

    def ensure_collection(self) -> None:
        if not self.client.collection_exists(self.collection):
            self.client.create_collection(
                collection_name=self.collection,
                vectors_config=models.VectorParams(size=VECTOR_SIZE, distance=models.Distance.COSINE),
            )

    def ensure_filter_indexes(self) -> None:
        schema = self.client.get_collection(self.collection).payload_schema
        for field in ("chapter_slug", "part"):
            if field not in schema:
                self.client.create_payload_index(
                    collection_name=self.collection,
                    field_name=field,
                    field_schema=models.PayloadSchemaType.KEYWORD,
                    wait=True,
                )

    @staticmethod
    def point_id(record: ChunkRecord) -> str:
        return str(uuid5(NAMESPACE_URL, f"{record.chapter_slug}:{record.chunk_index}"))

    def upsert(self, records: list[ChunkRecord], embeddings: list[list[float]]) -> None:
        points = [
            models.PointStruct(
                id=self.point_id(record),
                vector=embedding,
                payload={
                    "content": record.content,
                    "part": record.part,
                    "chapter_slug": record.chapter_slug,
                    "chapter_num": record.chapter_num,
                    "chapter_title": record.chapter_title,
                    "section": record.section,
                    "chunk_index": record.chunk_index,
                    "keywords": record.keywords,
                    "token_count": record.token_count,
                },
            )
            for record, embedding in zip(records, embeddings, strict=True)
        ]
        if points:
            self.client.upsert(collection_name=self.collection, points=points, wait=True)

    def has_chapter(self, chapter_slug: str) -> bool:
        result = self.client.count(
            collection_name=self.collection,
            count_filter=models.Filter(
                must=[models.FieldCondition(key="chapter_slug", match=models.MatchValue(value=chapter_slug))]
            ),
            exact=True,
        )
        return result.count > 0

    def chapter_passages(self, slug: str) -> list[dict]:
        """Study sessions draw from one explicitly selected chapter at a time."""
        points, _ = self.client.scroll(
            collection_name=self.collection,
            scroll_filter=models.Filter(must=[
                models.FieldCondition(key="chapter_slug", match=models.MatchValue(value=slug)),
            ]),
            limit=64,
            with_vectors=False,
            with_payload=True,
        )
        return [p.payload for p in points if p.payload and p.payload.get("chapter_slug") == slug]

    def search(self, vector: list[float], top_k: int, part: str | None = None, chapter_slug: str | None = None,
               allowed_chapters: list[str] | None = None):
        must: list[models.FieldCondition] = []
        if allowed_chapters is not None:
            if not allowed_chapters:
                return []
            must.append(models.FieldCondition(
                key="chapter_slug", match=models.MatchAny(any=allowed_chapters),
            ))
        if part:
            must.append(models.FieldCondition(key="part", match=models.MatchValue(value=part)))
        if chapter_slug:
            must.append(models.FieldCondition(key="chapter_slug", match=models.MatchValue(value=chapter_slug)))
        query_filter = models.Filter(must=must) if must else None
        return self.client.query_points(
            collection_name=self.collection,
            query=vector,
            query_filter=query_filter,
            limit=top_k,
            with_payload=True,
        ).points
