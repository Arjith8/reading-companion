from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class TTSRequest:
    text: str
    speaker: str
    language_code: str = "en-IN"
    sample_rate: int = 24000  # Hz


@dataclass
class STTRequest:
    audio_bytes: bytes
    language_code: str | None = None
    filename: str = "recording.webm"
    content_type: str = "audio/webm"


@dataclass
class STTResult:
    transcript: str
    language: str


class SpeechProvider(ABC):
    """
    Abstract base class for speech providers.

    Two capabilities:
      tts() — text → audio bytes (WAV/MP3/etc.)
      stt() — audio bytes → transcript
    """

    @abstractmethod
    def tts(self, request: TTSRequest) -> bytes:
        """Synthesise speech and return raw audio bytes."""
        ...

    @abstractmethod
    def stt(self, request: STTRequest) -> STTResult:
        """Transcribe audio bytes and return a transcript."""
        ...
