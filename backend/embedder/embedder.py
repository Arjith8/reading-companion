from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class EmbeddingResult:
    """A single text paired with its embedding vector."""
    text: str
    embedding: list[float]
    token_count: int


class Embedder(ABC):
    """
    Abstract base class for embedding implementations.

    Each implementation is responsible for calling its backing service
    and returning EmbeddingResults in the same order as the input texts.
    """

    @abstractmethod
    def embed(self, texts: list[str]) -> list[EmbeddingResult]:
        """
        Embed a batch of texts.

        Args:
            texts: List of strings to embed. Order is preserved in output.

        Returns:
            List of EmbeddingResult, one per input text, in the same order.
        """
        ...
