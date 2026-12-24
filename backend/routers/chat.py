import json
import os
from typing import Annotated, Iterator

import httpx
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from embedder.embedder_service import EmbedderService
from embedder.sarvam_embedder import SarvamEmbedder
from llm_provider.llm_provider_service import LLMProviderService
from llm_provider.sarvam import SarvamProvider
from query_service.query_service import QueryService
from query_service.rephraser import Rephraser
from query_service.search_service import SearchService
from vector_store.qdrant_store import QdrantStore

router = APIRouter(prefix="/chat", tags=["chat"])

_EMBED_MODEL = os.environ.get("SARVAM_EMBED_MODEL", "embeddinggemma-2")
_CHAT_MODEL = os.environ.get("SARVAM_CHAT_MODEL", "sarvam-105b")
_REPHRASE_MODEL = os.environ.get("SARVAM_REPHRASE_MODEL", "sarvam-105b")

_SYSTEM_PROMPT = """\
You are a knowledgeable reading companion for the book \
"Operating Systems: Three Easy Pieces" (OSTEP) by Remzi and Andrea Arpaci-Dusseau.

Answer the user's question using ONLY the provided context excerpts from the book.
- Be concise and precise. Prefer short paragraphs over bullet lists.
- Use technical terms correctly (TLB, paging, semaphore, inode, etc.).
- If the context does not contain enough information, say so honestly.
- Do NOT invent facts or reference chapters not present in the context.
- Cite the chapter and section at the end, e.g. (Ch. 19 · TLB Basic Algorithm).
"""


# ---------------------------------------------------------------------------
# Dependencies
# ---------------------------------------------------------------------------

def get_query_service() -> QueryService:
    provider = SarvamProvider()

    embed_llm = LLMProviderService(provider=provider, model_uri=_EMBED_MODEL)
    embedder = EmbedderService(embedder=SarvamEmbedder(embed_llm))

    rephrase_llm = LLMProviderService(provider=provider, model_uri=_REPHRASE_MODEL)
    rephraser = Rephraser(llm_service=rephrase_llm)

    search = SearchService(embedder=embedder, vector_store=QdrantStore())

    return QueryService(rephraser=rephraser, search_service=search)


def get_chat_llm() -> LLMProviderService:
    return LLMProviderService(
        provider=SarvamProvider(),
        model_uri=_CHAT_MODEL,
    )


# ---------------------------------------------------------------------------
# Request schema
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=10)
    part: str | None = None
    chapter_slug: str | None = None


# ---------------------------------------------------------------------------
# Streaming helper
# ---------------------------------------------------------------------------

def _build_context(results) -> str:
    parts = []
    for r in results:
        header = f"[Ch. {r.chapter_num} · {r.chapter_title}"
        if r.section:
            header += f" · {r.section}"
        header += "]"
        parts.append(f"{header}\n{r.content}")
    return "\n\n---\n\n".join(parts)


def _stream_sarvam(llm: LLMProviderService, messages: list[dict]) -> Iterator[str]:
    """
    Call Sarvam with stream=true and yield SSE-formatted lines.
    Each yielded string is a complete `data: ...\n\n` SSE event.
    """
    api_key = os.environ["SARVAM_API_KEY"]
    headers = {
        "Authorization": f"Bearer {api_key}",
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }

    payload = {
        "model": _CHAT_MODEL,
        "messages": messages,
        "stream": True,
        "temperature": 0.3,
        "max_tokens": 1024,
    }

    with httpx.Client(timeout=120.0) as client:
        with client.stream(
            "POST",
            "https://api.sarvam.ai/v2/chat/completions",
            headers=headers,
            json=payload,
        ) as response:
            response.raise_for_status()
            for line in response.iter_lines():
                if not line or line == "data: [DONE]":
                    continue
                if line.startswith("data: "):
                    raw = line[6:]
                    try:
                        chunk = json.loads(raw)
                        delta = chunk["choices"][0]["delta"].get("content", "")
                        if delta:
                            yield f"data: {json.dumps({'token': delta})}\n\n"
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue

    yield "data: [DONE]\n\n"


# ---------------------------------------------------------------------------
# Route
# ---------------------------------------------------------------------------

@router.post("")
def chat(
    body: ChatRequest,
    query_svc: Annotated[QueryService, Depends(get_query_service)],
    chat_llm: Annotated[LLMProviderService, Depends(get_chat_llm)],
):
    # 1. Rephrase + search
    result = query_svc.run(
        query=body.query,
        top_k=body.top_k,
        part=body.part,
        chapter_slug=body.chapter_slug,
    )

    # 2. Build context from retrieved chunks
    context = _build_context(result.results)

    # 3. Build messages
    messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                f"Context from the book:\n\n{context}\n\n"
                f"Question: {body.query}"
            ),
        },
    ]

    # 4. Stream back as SSE
    # Prepend a metadata event so the FE knows the rephrased query and sources
    sources = [
        {
            "chapter_title": r.chapter_title,
            "chapter_slug": r.chapter_slug,
            "chapter_num": r.chapter_num,
            "section": r.section,
            "score": r.score,
        }
        for r in result.results
    ]
    metadata = json.dumps({
        "type": "metadata",
        "rephrased_query": result.rephrased_query,
        "sources": sources,
    })

    def generate():
        yield f"data: {metadata}\n\n"
        yield from _stream_sarvam(chat_llm, messages)

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
