import base64
import os

import httpx

from .speech_provider import SpeechProvider, STTRequest, STTResult, TTSRequest

_STT_URL = "https://api.sarvam.ai/speech-to-text"
_TTS_URL = "https://api.sarvam.ai/text-to-speech"
_DEFAULT_STT_MODEL = "saaras:v4"
_DEFAULT_TTS_MODEL = "bulbul:v4-flash"
_DEFAULT_SPEAKER = "shubh_enhi_ads"


def _api_headers(api_key: str) -> dict[str, str]:
    return {
        "api-subscription-key": api_key,
        "Authorization": f"Bearer {api_key}",
    }


class SarvamSpeechProvider(SpeechProvider):
    """Sarvam Saaras speech recognition and Bulbul speech synthesis."""

    def __init__(self) -> None:
        api_key = os.environ.get("SARVAM_API_KEY")
        if not api_key:
            raise EnvironmentError("SARVAM_API_KEY is not set")
        self._api_key = api_key
        self._stt_model = os.environ.get("SARVAM_STT_MODEL", _DEFAULT_STT_MODEL)
        self._tts_model = os.environ.get("SARVAM_TTS_MODEL", _DEFAULT_TTS_MODEL)

    def tts(self, request: TTSRequest) -> bytes:
        payload = {
            "text": request.text[:2500],
            "language_code": request.language_code,
            "model": self._tts_model,
            "speaker": request.speaker or os.environ.get("SARVAM_TTS_SPEAKER", _DEFAULT_SPEAKER),
            "speech_sample_rate": request.sample_rate,
            "output_audio_codec": "wav",
        }
        response = httpx.post(
            _TTS_URL,
            headers={**_api_headers(self._api_key), "Content-Type": "application/json"},
            json=payload,
            timeout=120.0,
        )
        response.raise_for_status()
        audios = response.json().get("audios") or []
        if not audios:
            raise RuntimeError("Sarvam TTS returned no audio")
        return base64.b64decode(audios[0])

    def stt(self, request: STTRequest) -> STTResult:
        data = {"model": self._stt_model, "mode": "transcribe"}
        if request.language_code:
            data["language_code"] = request.language_code

        # MediaRecorder includes a codec parameter. Sarvam expects the base media type.
        media_type = request.content_type.partition(";")[0].strip()
        response = httpx.post(
            _STT_URL,
            headers=_api_headers(self._api_key),
            data=data,
            files={"file": (request.filename, request.audio_bytes, media_type)},
            timeout=120.0,
        )
        response.raise_for_status()
        payload = response.json()
        return STTResult(
            transcript=payload.get("transcript", ""),
            language=payload.get("language_code") or request.language_code or "unknown",
        )
