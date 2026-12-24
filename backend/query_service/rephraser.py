"""
Rephraser — strips conversational fluff from a user query so the embedder
gets a clean, intent-focused string to embed.

Uses a single non-streaming LLM call via LLMProviderService.
"""
from pydantic import BaseModel

from llm_provider.llm_provider_service import LLMProviderService

_SYSTEM_PROMPT = """\
You are a query optimizer for a semantic search engine over an operating systems textbook.

Given the user's raw question, return a concise, keyword-rich rephrasing that:
- Removes conversational filler ("can you explain", "I want to know", "help me understand")
- Keeps all technical terms intact (TLB, paging, semaphore, inode, etc.)
- Is one sentence, no longer than 20 words
- Returns ONLY the rephrased query, no explanation, no punctuation beyond the sentence itself
"""


class _ChatResponse(BaseModel):
    class _Choice(BaseModel):
        class _Message(BaseModel):
            content: str | None = None
        message: _Message
    choices: list[_Choice]


class Rephraser:
    def __init__(self, llm_service: LLMProviderService) -> None:
        self._llm = llm_service

    def rephrase(self, query: str) -> str:
        """Return a rephrased, embedding-optimised version of the query."""
        raw = self._llm.request({
            "messages": [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": query},
            ],
            "temperature": 0.0,
            "max_tokens": 60,
        })
        response = _ChatResponse.model_validate(raw)
        rephrased = response.choices[0].message.content
        if not rephrased:
            return query
        return rephrased.strip() or query
