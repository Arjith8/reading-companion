import os

import httpx

from .llm_provider import LLMProvider, LLMRequest, LLMResponse

_BASE_URL = "https://api.sarvam.ai/v2"
_DEFAULT_TIMEOUT = 120.0


class SarvamProvider(LLMProvider):
    """Provider for Sarvam's OpenAI-compatible chat and embeddings APIs."""

    def __init__(self) -> None:
        api_key = os.environ.get("SARVAM_API_KEY")
        if not api_key:
            raise EnvironmentError("SARVAM_API_KEY is not set")

        self._base_headers = {
            "Authorization": f"Bearer {api_key}",
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }

    def request(self, request: LLMRequest, model_uri: str) -> LLMResponse:
        headers = {**self._base_headers, **(request.headers or {})}
        payload = {**request.payload, "model": model_uri}
        endpoint = "chat/completions" if "messages" in payload else "embeddings"

        with httpx.Client(timeout=_DEFAULT_TIMEOUT) as client:
            response = client.post(
                f"{_BASE_URL}/{endpoint}",
                headers=headers,
                json=payload,
            )
            response.raise_for_status()

        return LLMResponse(
            data=response.json(),
            status_code=response.status_code,
            model_uri=model_uri,
        )
