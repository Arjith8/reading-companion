import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from migrations.run_migrations import run as run_migrations
from routers import study, books, search, chat, transcribe, reader

stored_voice = os.getenv("ENABLE_LOCAL_VOICE_SESSIONS") == "true"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if stored_voice:
        run_migrations()
    yield


app = FastAPI(title="Sarvam Reading Companion API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(books.router)
app.include_router(study.router)
app.include_router(search.router)
app.include_router(chat.router)
app.include_router(transcribe.router)
if stored_voice:
    from routers import voice

    app.include_router(voice.router)
app.include_router(reader.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}
