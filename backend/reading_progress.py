"""Validate the subset of browser reader state that can travel between devices."""

import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

from db import get_connection

Positive = Annotated[int, Field(ge=1, le=10_000_000)]
Index = Annotated[int, Field(ge=0, le=10_000_000)]
Seconds = Annotated[float, Field(ge=0, le=86400, allow_inf_nan=False)]
Timestamp = Annotated[int, Field(ge=0, le=10**14)]
Chapter = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,6}$")]


class StrictState(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Bookmark(StrictState):
    chapter: Positive
    page: Positive
    offset: float
    marker: float | None = None
    end: bool = False
    zoom: float | None = Field(default=None, gt=0, le=1000)
    savedAt: Timestamp = 0


class Mark(StrictState):
    chapter: Positive
    page: Positive
    from_: Index = Field(alias="from")
    to: Index
    text: str = Field(max_length=100_000)
    note: str | None = Field(default=None, max_length=50_000)


class Day(StrictState):
    date: Index
    pages: Index
    goal: Positive
    met: bool


class Plan(StrictState):
    date: Index
    goal: Positive
    nextGoal: Positive | None = None
    count: Index
    shown: bool
    met: bool
    history: list[Day] = Field(max_length=31)
    paper: dict[Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")], Annotated[int, Field(ge=1, le=999)]] = Field(default_factory=dict)
    time: dict[Annotated[str, Field(pattern=r"^(sample|[a-f0-9]{64}):[0-9]+:[0-9]+$")], Seconds]


class PaperNote(StrictState):
    id: str = Field(pattern=r"^[a-f0-9]{32}$")
    page: Positive
    at: Timestamp
    quote: str = Field(max_length=2000)
    note: str = Field(max_length=2000)
    question: str = Field(max_length=500)
    reviewed: Timestamp = 0


class PaperBook(StrictState):
    title: str = Field(max_length=200)
    author: str = Field(max_length=120)
    isbn: str = Field(pattern=r"^(?:97[89][0-9]{10}|[0-9]{9}[0-9X])?$")
    pages: Positive | None = None
    page: Positive
    savedAt: Timestamp
    notes: list[PaperNote] = Field(max_length=1000)
    deleted: bool = False


# The allowlist excludes conversations, the personal book library and account state.
types = {
    "paper": TypeAdapter(PaperBook),
    "position": TypeAdapter(Bookmark),
    "pace": TypeAdapter(list[Seconds | None]),
    "highlights": TypeAdapter(list[Mark]),
    "progress": TypeAdapter(dict[Chapter, Literal["not-started", "in-progress", "quick-scan", "completed"]]),
    "finishedAt": TypeAdapter(dict[Chapter, Timestamp]),
    "streak": TypeAdapter(Plan),
    "lastVisit": TypeAdapter(Timestamp),
}
keys = re.compile(
    r"ostep_(progress|finishedAt)|reading:(streak|lastVisit)|reading:paper:[a-f0-9]{32}|"
    r"reading:(?:sample|[a-f0-9]{64}):(position|highlights|pace:[1-9][0-9]{0,6})|"
    r"reading:[a-f0-9]{64}:(progress|finishedAt)"
)


class SyncRequest(BaseModel):
    account_id: UUID
    revision: int = Field(ge=0, le=2**53 - 1)
    changes: dict[str, str] = Field(default_factory=dict, max_length=1500)

    @model_validator(mode="after")
    def validate_changes(self):
        if sum(len(value.encode()) for value in self.changes.values()) > 5_000_000:
            raise ValueError("Too much progress in one update.")
        for key, value in self.changes.items():
            if not keys.fullmatch(key):
                raise ValueError("Unknown progress key.")
            if key.startswith("reading:paper:"):
                kind = "paper"
            elif ":pace:" in key:
                kind = "pace"
            else:
                kind = re.split("[:_]", key)[-1]
            types[kind].validate_json(value, strict=True)
        return self


def sync_progress(body: SyncRequest, account: dict | None):
    if not account:
        raise HTTPException(401, "Sign in to sync your progress.")
    if account["id"] != body.account_id:
        raise HTTPException(403, "Your account changed. Reload the reader.")
    with get_connection() as conn:
        # Serialize only this reader's updates, including the first save on a new device.
        conn.execute("SELECT id FROM reader_accounts WHERE id = %s FOR UPDATE", (body.account_id,))
        current = conn.execute(
            "SELECT COALESCE(max(revision), 0) AS revision FROM reader_progress WHERE account_id = %s",
            (body.account_id,),
        ).fetchone()["revision"]
        since = body.revision if body.revision <= current else 0
        rows = conn.execute("""
            SELECT key, payload FROM reader_progress WHERE account_id = %s AND revision > %s
        """, (body.account_id, since)).fetchall()
        incoming = {row["key"]: row["payload"] for row in rows}
        # Let the browser merge concurrent edits before replacing the affected keys.
        conflicts = incoming.keys() & body.changes.keys()
        accepted = body.changes.keys() - conflicts
        if accepted:
            current += 1
            with conn.cursor() as cur:
                cur.executemany("""
                    INSERT INTO reader_progress (account_id, key, payload, revision)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (account_id, key) DO UPDATE
                    SET payload = excluded.payload, revision = excluded.revision
                """, [(body.account_id, key, body.changes[key], current) for key in accepted])
    return {"revision": current, "changes": incoming}
