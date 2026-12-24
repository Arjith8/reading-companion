from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class LLMRequest:
    """Generic request envelope passed to any LLM provider."""
    payload: dict          # the raw request body sent to the API
    headers: dict | None = None   # optional extra headers (e.g. HTTP-Referer)


@dataclass
class LLMResponse:
    """Raw response envelope returned by any LLM provider."""
    data: dict             # parsed JSON body from the API
    status_code: int
    model_uri: str         # echoed back so callers can log/trace which model responded


class LLMProvider(ABC):
    """
    Abstract base class for LLM provider backends.

    Intentionally minimal — just one method. Each higher-level service
    (embedder, keyword extractor, etc.) owns its own request shape and
    validates the response dict into a typed Pydantic model itself.
    """

    @abstractmethod
    def request(self, request: LLMRequest, model_uri: str) -> LLMResponse:
        """
        Send a request to the provider and return the raw response.

        Args:
            request:   The request envelope containing the payload and headers.
        model_uri: The model identifier to route to (e.g. 'sarvam-105b').

        Returns:
            LLMResponse with the parsed JSON body and status code.

        Raises:
            httpx.HTTPStatusError: on non-2xx responses.
        """
        ...
