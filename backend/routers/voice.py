"""Sarvam-powered voice sessions for read-aloud and conversational study."""

import asyncio
import base64
import json
import os
import struct
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from pydantic import BaseModel

from db import get_connection
from speech_provider.sarvam_speech import SarvamSpeechProvider
from speech_provider.speech_service import SpeechService

router = APIRouter(prefix="/voice", tags=["voice"])

DEFAULT_SPEAKER = os.environ.get("SARVAM_TTS_SPEAKER", "shubh_enhi_ads")
DEFAULT_LANGUAGE = os.environ.get("SARVAM_LANGUAGE_CODE", "en-IN")
DEFAULT_INSTRUCTIONS = (
    "You are a friendly, concise reading companion. Keep spoken answers short, "
    "clear, and grounded in the user's book context."
)


def pcm16_to_wav(pcm: bytes, sample_rate: int) -> bytes:
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF", 36 + len(pcm), b"WAVE", b"fmt ", 16, 1, 1,
        sample_rate, sample_rate * 2, 2, 16, b"data", len(pcm),
    )
    return header + pcm


def _insert_turn(session_id: UUID, role: str, audio: bytes, sample_rate: int = 22050) -> UUID:
    duration_ms = int(len(audio) / 2 / sample_rate * 1000) if audio else 0
    with get_connection() as conn:
        row = conn.execute(
            """
            INSERT INTO voice_turns (session_id, role, seq, sample_rate, duration_ms, audio)
            VALUES (%(sid)s, %(role)s,
                    COALESCE((SELECT MAX(seq) + 1 FROM voice_turns WHERE session_id = %(sid)s), 1),
                    %(rate)s, %(dur)s, %(audio)s)
            RETURNING id
            """,
            {"sid": session_id, "role": role, "rate": sample_rate,
             "dur": duration_ms, "audio": audio},
        ).fetchone()
        return row["id"]


def _store_transcript(turn_id: UUID, transcript: str) -> None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE voice_turns SET transcript = %(t)s WHERE id = %(id)s",
            {"t": transcript, "id": turn_id},
        )


def _create_session(speaker: str, instructions: str) -> tuple[UUID, str]:
    title = f"Voice · {datetime.now().strftime('%b %d, %H:%M')}"
    with get_connection() as conn:
        row = conn.execute(
            """
            INSERT INTO voice_sessions (title, voice, instructions)
            VALUES (%(title)s, %(speaker)s, %(instructions)s)
            RETURNING id
            """,
            {"title": title, "speaker": speaker, "instructions": instructions},
        ).fetchone()
        return row["id"], title


def _finalize_session(session_id: UUID) -> None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE voice_sessions SET ended_at = now() WHERE id = %(id)s AND ended_at IS NULL",
            {"id": session_id},
        )


def _answer_and_speak(transcript: str, speaker: str, language_code: str,
                      completed: list[str], full_book: bool = False) -> tuple[str, bytes] | None:
    # Import lazily so health checks and non-voice routes do not require a key.
    from routers.chat import (
        ChatRequest, _build_context, _supported, get_chat_llm, scoped_query_service, search_book,
    )

    body = ChatRequest(query=transcript, completed_chapters=completed, full_book=full_book)
    result = search_book(body, scoped_query_service(body))
    if result is None or not result.results:
        return None
    context = _build_context(result.results)
    if not full_book and not _supported(get_chat_llm(), transcript, context):
        return None
    response = get_chat_llm().request({
        "messages": [
            {"role": "system", "content": DEFAULT_INSTRUCTIONS},
            {"role": "user", "content": f"Book context:\n\n{context}\n\nQuestion: {transcript}"},
        ],
        "temperature": 0.4,
        "max_tokens": 500,
    })
    answer = response["choices"][0]["message"].get("content", "")
    audio = SpeechService(SarvamSpeechProvider()).tts(
        answer,
        speaker=speaker,
        language_code=language_code,
    )
    return answer, audio


@router.websocket("/session")
async def voice_session(
    websocket: WebSocket,
    speaker: str = DEFAULT_SPEAKER,
    language_code: str = DEFAULT_LANGUAGE,
    instructions: str | None = None,
) -> None:
    """Accept buffered audio turns and return Sarvam STT/chat/TTS results.

    Client messages:
      {"type":"reading.scope", "completed_chapters":["cpu-api"]}
      {"type":"reading.permission", "approved":true}  # one pending question only
      {"type": "input_audio_buffer.append", "audio": "<base64>"}
      {"type": "input_audio_buffer.commit", "filename": "recording.webm"}
      {"type": "input_text", "text": "..."}
    """
    await websocket.accept()
    instructions = instructions or DEFAULT_INSTRUCTIONS
    try:
        session_id, _ = await asyncio.to_thread(_create_session, speaker, instructions)
    except Exception as exc:
        await websocket.send_json({"type": "voice.error", "message": f"Database unavailable: {exc}"})
        await websocket.close()
        return

    audio_buffer = bytearray()
    await websocket.send_json({"type": "voice.session", "session_id": str(session_id)})

    async def process_turn(audio_bytes: bytes, filename: str, content_type: str) -> None:
        stt = SpeechService(SarvamSpeechProvider())
        result = await asyncio.to_thread(
            stt.stt,
            audio_bytes,
            language_code=language_code,
            filename=filename,
            content_type=content_type,
        )
        transcript = result.transcript.strip()
        if not transcript:
            await websocket.send_json({"type": "voice.error", "message": "No speech detected"})
            return
        user_turn = await asyncio.to_thread(_insert_turn, session_id, "user", audio_bytes)
        await asyncio.to_thread(_store_transcript, user_turn, transcript)
        await websocket.send_json({
            "type": "conversation.item.input_audio_transcription.completed",
            "transcript": transcript,
        })
        await answer_turn(transcript)

    completed = []
    pending = None

    async def answer_turn(question: str, approved: bool = False):
        nonlocal pending
        pending = None
        result = await asyncio.to_thread(
            _answer_and_speak, question, speaker, language_code, completed, approved
        )
        if result is None:
            pending = question
            await websocket.send_json({"type": "permission_required", "question": question})
            return
        answer, response_audio = result
        assistant_turn = await asyncio.to_thread(_insert_turn, session_id, "assistant", response_audio, 24000)
        await websocket.send_json({"type": "response.text.done", "text": answer})
        await websocket.send_json({
            "type": "response.audio.done",
            "audio": base64.b64encode(response_audio).decode("ascii"),
            "turn_id": str(assistant_turn),
        })

    try:
        while True:
            data = json.loads(await websocket.receive_text())
            message_type = data.get("type")
            if message_type == "input_audio_buffer.append":
                audio_buffer.extend(base64.b64decode(data.get("audio", "")))
            elif message_type == "input_audio_buffer.commit":
                audio_bytes = bytes(audio_buffer)
                audio_buffer.clear()
                if audio_bytes:
                    await process_turn(
                        audio_bytes,
                        data.get("filename", "recording.webm"),
                        data.get("content_type", "audio/webm"),
                    )
            elif message_type == "input_text" and data.get("text"):
                await answer_turn(data["text"])
            elif message_type == "reading.scope":
                from routers.chat import ChatRequest
                completed = ChatRequest(query="scope", completed_chapters=data["completed_chapters"]).completed_chapters
                pending = None
            elif message_type == "reading.permission" and pending:
                if data.get("approved") is True:
                    await answer_turn(pending, approved=True)
                else:
                    pending = None
            elif message_type == "session.close":
                break
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        await websocket.send_json({"type": "voice.error", "message": str(exc)})
    finally:
        await asyncio.to_thread(_finalize_session, session_id)
        try:
            await websocket.close()
        except Exception:
            pass


class VoiceSessionSummary(BaseModel):
    id: UUID
    title: str
    voice: str
    created_at: datetime
    ended_at: datetime | None
    turn_count: int
    total_ms: int


class VoiceTurnMeta(BaseModel):
    id: UUID
    role: str
    seq: int
    sample_rate: int
    duration_ms: int
    transcript: str | None
    created_at: datetime


class VoiceSessionDetail(BaseModel):
    id: UUID
    title: str
    voice: str
    instructions: str | None
    created_at: datetime
    ended_at: datetime | None
    turns: list[VoiceTurnMeta]


@router.get("/sessions", response_model=list[VoiceSessionSummary])
def list_sessions() -> list[VoiceSessionSummary]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT s.id, s.title, s.voice, s.created_at, s.ended_at,
                   COUNT(t.id)::int AS turn_count,
                   COALESCE(SUM(t.duration_ms), 0)::int AS total_ms
            FROM voice_sessions s LEFT JOIN voice_turns t ON t.session_id = s.id
            GROUP BY s.id ORDER BY s.created_at DESC LIMIT 50
            """
        ).fetchall()
    return [VoiceSessionSummary(**row) for row in rows]


@router.get("/sessions/{session_id}", response_model=VoiceSessionDetail)
def get_session(session_id: UUID) -> VoiceSessionDetail:
    with get_connection() as conn:
        session = conn.execute(
            "SELECT id, title, voice, instructions, created_at, ended_at FROM voice_sessions WHERE id = %(id)s",
            {"id": session_id},
        ).fetchone()
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")
        turns = conn.execute(
            "SELECT id, role, seq, sample_rate, duration_ms, transcript, created_at FROM voice_turns WHERE session_id = %(id)s ORDER BY seq",
            {"id": session_id},
        ).fetchall()
    return VoiceSessionDetail(**session, turns=[VoiceTurnMeta(**t) for t in turns])


@router.get("/sessions/{session_id}/turns/{turn_id}/audio")
def get_turn_audio(session_id: UUID, turn_id: UUID) -> Response:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT audio FROM voice_turns WHERE id = %(tid)s AND session_id = %(sid)s",
            {"tid": turn_id, "sid": session_id},
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Turn not found")
    return Response(content=row["audio"], media_type="audio/wav")


@router.delete("/sessions/{session_id}")
def delete_session(session_id: UUID) -> dict:
    with get_connection() as conn:
        result = conn.execute("DELETE FROM voice_sessions WHERE id = %(id)s", {"id": session_id})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": str(session_id)}
