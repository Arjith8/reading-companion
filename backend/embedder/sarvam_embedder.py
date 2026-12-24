from pydantic import BaseModel

from llm_provider.llm_provider_service import LLMProviderService
from .embedder import Embedder, EmbeddingResult


# ------------------------------------------------------------------
# Pydantic models for Sarvam's OpenAI-compatible embeddings response shape
# ------------------------------------------------------------------

class _EmbeddingObject(BaseModel):
    object: str
    index: int
    embedding: list[float]


class _UsageObject(BaseModel):
    prompt_tokens: int
    total_tokens: int


class _EmbeddingsResponse(BaseModel):
    object: str
    data: list[_EmbeddingObject]
    model: str
    usage: _UsageObject


# Keep batches comfortably below the embeddings request limits.
_BATCH_SIZE = 96


class SarvamEmbedder(Embedder):
    """Embed text with Sarvam's EmbeddingGemma 2 model."""

    def __init__(self, llm_service: LLMProviderService) -> None:
        self._llm = llm_service

    def embed(self, texts: list[str]) -> list[EmbeddingResult]:
        results: list[EmbeddingResult] = []

        for batch_start in range(0, len(texts), _BATCH_SIZE):
            batch = texts[batch_start : batch_start + _BATCH_SIZE]
            raw = self._llm.request({"input": batch, "encoding_format": "float"})
            response = _EmbeddingsResponse.model_validate(raw)

            # API guarantees data is returned in order, but we sort by index
            # defensively in case the provider ever reorders batches.
            ordered = sorted(response.data, key=lambda e: e.index)

            for item, text in zip(ordered, batch):
                results.append(EmbeddingResult(
                    text=text,
                    embedding=item.embedding,
                    token_count=response.usage.prompt_tokens // len(batch)
                    if response.usage.prompt_tokens
                    else 0,
                ))

        return results
