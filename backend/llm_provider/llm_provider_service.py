from .llm_provider import LLMProvider, LLMRequest, LLMResponse


class LLMProviderService:
    """
    Thin service wrapper around a LLMProvider.

    Binds a provider implementation to a specific model URI so callers
    don't have to pass the model on every call.

    Example:
        from llm_provider.sarvam import SarvamProvider
        from llm_provider.llm_provider_service import LLMProviderService

        service = LLMProviderService(
            provider=SarvamProvider(),
            model_uri="embeddinggemma-2",
        )
        response = service.request({"input": ["some text"], "encoding_format": "float"})
    """

    def __init__(self, provider: LLMProvider, model_uri: str) -> None:
        self._provider = provider
        self._model_uri = model_uri

    def request(self, payload: dict, headers: dict | None = None) -> dict:
        """
        Send a request to the bound model and return the raw response dict.

        Args:
            payload: The request body (without 'model' — that's injected automatically).
            headers: Optional extra headers to merge in.

        Returns:
            Parsed JSON response body as a plain dict.
        """
        llm_request = LLMRequest(payload=payload, headers=headers)
        response = self._provider.request(llm_request, self._model_uri)
        return response.data
