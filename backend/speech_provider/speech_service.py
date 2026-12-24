from .speech_provider import SpeechProvider, TTSRequest, STTRequest, STTResult


class SpeechService:
    """
    High-level service for speech synthesis and transcription.

    Takes a SpeechProvider at init time so the backing implementation
    can be swapped without changing any calling code.

    Example:
        from speech_provider.sarvam_speech import SarvamSpeechProvider
        from speech_provider.speech_service import SpeechService

        service = SpeechService(provider=SarvamSpeechProvider())
        audio = service.tts("Hello from your reading companion!")
        result = service.stt(audio_bytes)
        print(result.transcript)
    """

    def __init__(self, provider: SpeechProvider) -> None:
        self._provider = provider

    def tts(
        self,
        text: str,
        speaker: str = "",
        language_code: str = "en-IN",
        sample_rate: int = 24000,
    ) -> bytes:
        """Synthesise text to audio bytes."""
        return self._provider.tts(TTSRequest(
            text=text,
            speaker=speaker,
            language_code=language_code,
            sample_rate=sample_rate,
        ))

    def stt(
        self,
        audio_bytes: bytes,
        language_code: str | None = None,
        filename: str = "recording.webm",
        content_type: str = "audio/webm",
    ) -> STTResult:
        """Transcribe audio bytes to text."""
        return self._provider.stt(STTRequest(
            audio_bytes=audio_bytes,
            language_code=language_code,
            filename=filename,
            content_type=content_type,
        ))
