from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from speech_provider.sarvam_speech import SarvamSpeechProvider
from speech_provider.speech_service import SpeechService

router = APIRouter(prefix="/transcribe", tags=["transcribe"])


class TranscribeResponse(BaseModel):
    transcript: str


class SpeakRequest(BaseModel):
    text: str
    language_code: str = "en-IN"
    speaker: str | None = None


@router.post("", response_model=TranscribeResponse)
async def transcribe(audio: UploadFile = File(...)):
    """
    Receive a recorded audio blob from the browser (webm/wav),
    send it to Sarvam Saaras v4, and return the transcript.
    """
    if not audio.content_type or not any(
        t in audio.content_type for t in ("audio", "octet-stream", "webm", "wav", "ogg")
    ):
        raise HTTPException(status_code=415, detail="Expected an audio file")

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    try:
        service = SpeechService(provider=SarvamSpeechProvider())
        result = service.stt(
            audio_bytes,
            filename=audio.filename or "recording.webm",
            content_type=audio.content_type or "audio/webm",
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Transcription failed: {e}")

    return TranscribeResponse(transcript=result.transcript)


@router.post("/speak")
async def speak(body: SpeakRequest):
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="Text is required")
    try:
        service = SpeechService(provider=SarvamSpeechProvider())
        audio = service.tts(
            body.text,
            speaker=body.speaker or "",
            language_code=body.language_code,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Speech synthesis failed: {e}")
    return Response(content=audio, media_type="audio/wav")
