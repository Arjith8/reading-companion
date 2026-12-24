
# Sarvam Reading Companion Backend

FastAPI backend for the reading companion. Sarvam handles chat, embeddings, speech-to-text, and text-to-speech. Qdrant Cloud stores and retrieves the 768-dimensional `embeddinggemma-2` vectors; PostgreSQL stores voice-session metadata and audio turns.

## Required environment

Copy the root `.env.example` to `.env` and provide:

- `SARVAM_API_KEY`
- `QDRANT_URL`
- `QDRANT_API_KEY`
- `DATABASE_URL`

## Commands

```bash
uv sync
uv run fastapi dev main.py
uv run python ingest.py
```

Ingestion parses the bundled reading material, chunks it, embeds it with Sarvam EmbeddingGemma 2, and upserts the records into Qdrant.
