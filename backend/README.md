
# Sarvam Reading Companion Backend

FastAPI backend for the reading companion. Sarvam handles chat, embeddings, speech-to-text, and text-to-speech. Qdrant Cloud stores and retrieves the 768-dimensional `embeddinggemma-2` vectors; PostgreSQL stores voice-session metadata and audio turns.

[Feature and integration overview](../README.md#sarvam-products-used) · [Reading scope results](evaluation/README.md#live-permission-replay)

## Start the API

From the repository root, run `make setup`, configure the ignored root `.env` from [the template](../.env.example), then `make be`. PostgreSQL starts first. FastAPI runs migrations only when stored voice sessions are enabled for local use. Check [health](http://localhost:8000/health) and the [interactive API](http://localhost:8000/docs). Use `make restart` after changing server settings or rebuilding the container.

For a local Python process, use Python 3.14 or later and uv. For stored voice sessions, point `DATABASE_URL` at a running PostgreSQL instance reachable from the host. Compose uses `db` inside its network. From this directory run:

```sh
uv sync
uv run --env-file ../.env uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

## Configuration

- `SARVAM_API_KEY` authorizes the reader integrations listed in the [product table](../README.md#sarvam-products-used). The sample environment sets models, voice and language. `SARVAM_GATE=prism` enables the default evidence check. Uncertain decisions receive a second review requiring matching quotes. Provider failures at this check request permission.
- `QDRANT_URL`, `QDRANT_API_KEY` and `QDRANT_COLLECTION` select the semantic index. PostgreSQL holds the separate voice-session records. Reader notes, chats and highlights stay in browser storage.
- The optional [Voice Agents settings](../README.md#voice-agents) enable a deployed tutor. The workspace and app IDs must match the server configuration. Only the backend signs the temporary connection.

## Routes and data

| Route | Responsibility |
|---|---|
| `GET /books/ostep/{slug}`, `GET /books/ostep/{slug}/pages/{number}` | Page count, aspect ratio, page image and selectable words. PDF pages are numbered from one and word offsets from zero. |
| `POST /chat` | Streams metadata, source locations and answer tokens. A selected excerpt supplies its own context. Otherwise, the server restricts hybrid search to eligible chapters unless the reader grants one full-book search. |
| `POST /study`, `POST /reader/recall` | Generate quiz or revision cards for eligible chapters and check an editable recall answer. |
| `POST /reader/translate` | Translate English into Hindi or Tamil, preserving protected code and terms. The PDF viewer splits long selections into blocks. |
| `POST /transcribe`, `POST /reader/dictate`, `POST /transcribe/speak` | Transcribe questions, dictate a note with selected vocabulary, or synthesize audio. |
| `GET /reader/scan`, `POST /reader/scan/parse`, `POST /reader/scan` | Serve the saved exercise, parse the original exercise using Document AI, or answer from a single region. Live parsing is cached per process. |
| `GET /reader/agent`, `POST /reader/agent` | Check availability and prepare a scoped revision call. |
| `/voice/session`, `/voice/sessions` and subpaths | Optional recording WebSocket and session history, playback and deletion endpoints. |

Stored voice routes are disabled by default. Setting `ENABLE_LOCAL_VOICE_SESSIONS=true` and restarting the API enables them for everyone who can reach the server. The flag controls route registration. Compose publishes port 8000 on all host interfaces by default. For a private single-user setup, bind the backend to `127.0.0.1:8000:8000` in Compose before enabling these routes. Keep them disabled on shared deployments.

## Indexing and verification

Run `make ingest` from the repository root for an empty Qdrant collection. Ingestion skips indexed chapters. For different chunking rules use a new collection and rebuild the [PDF source map](pdf_parser/source_map.py) from this directory with `uv run python -m pdf_parser.source_map`. Restart the API to refresh the cached keyword index and source map.

```sh
uv run python -m unittest discover -s tests
```

`make eval` at the root replays saved results locally. The [evaluation guide](evaluation/README.md) explains the recorded permission decisions and how to distinguish retrieval, answer quality and source accuracy.
