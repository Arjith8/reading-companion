from .embedder import Embedder, EmbeddingResult


class EmbedderService:
    """
    High-level service for embedding text.

    Takes an Embedder implementation at init time so the backing model
    can be swapped without changing any calling code.

    Example:
        from llm_provider.sarvam import SarvamProvider
        from llm_provider.llm_provider_service import LLMProviderService
        from embedder.sarvam_embedder import SarvamEmbedder
        from embedder.embedder_service import EmbedderService

        llm_service = LLMProviderService(
            provider=SarvamProvider(),
            model_uri="embeddinggemma-2",
        )
        service = EmbedderService(embedder=SarvamEmbedder(llm_service))
        results = service.embed(["what is a process?", "how does virtual memory work?"])
    """

    def __init__(self, embedder: Embedder) -> None:
        self._embedder = embedder

    def embed(self, texts: list[str]) -> list[EmbeddingResult]:
        """Embed a list of texts and return results in the same order."""
        if not texts:
            return []
        return self._embedder.embed(texts)

    def embed_one(self, text: str) -> EmbeddingResult:
        """Convenience method for embedding a single string."""
        return self._embedder.embed([text])[0]
