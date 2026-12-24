from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from llm_provider.sarvam import SarvamProvider
from llm_provider.llm_provider_service import LLMProviderService
from embedder.sarvam_embedder import SarvamEmbedder
from embedder.embedder_service import EmbedderService
from vector_store.qdrant_store import QdrantStore

router = APIRouter(prefix="/search", tags=["search"])


# ---------------------------------------------------------------------------
# Dependency — embedder service (constructed once per request, cheap since
# it holds no state beyond the API key read at init)
# ---------------------------------------------------------------------------

def get_embedder_service() -> EmbedderService:
    llm_service = LLMProviderService(
        provider=SarvamProvider(),
        model_uri="embeddinggemma-2",
    )
    return EmbedderService(embedder=SarvamEmbedder(llm_service))


# ---------------------------------------------------------------------------
# Request / response schemas
# ---------------------------------------------------------------------------

class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=20)
    part: str | None = Field(default=None, description="Filter by book part")
    chapter_slug: str | None = Field(default=None, description="Filter by chapter slug")


class ChunkResult(BaseModel):
    content: str
    chapter_title: str
    chapter_slug: str
    chapter_num: int
    section: str | None
    part: str
    chunk_index: int
    score: float


class SearchResponse(BaseModel):
    results: list[ChunkResult]
    query: str
    total: int


# ---------------------------------------------------------------------------
# Route
# ---------------------------------------------------------------------------

@router.post("", response_model=SearchResponse)
def search(
    body: SearchRequest,
    embedder: Annotated[EmbedderService, Depends(get_embedder_service)],
):
    # Embed the query
    try:
        result = embedder.embed_one(body.query)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Embedding failed: {e}")

    points = QdrantStore().search(
        vector=result.embedding,
        top_k=body.top_k,
        part=body.part,
        chapter_slug=body.chapter_slug,
    )
    results = [ChunkResult(**(point.payload or {}), score=point.score) for point in points]

    return SearchResponse(
        results=results,
        query=body.query,
        total=len(results),
    )
