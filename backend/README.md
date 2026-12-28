
# Sarvam Reading Companion Backend

FastAPI backend for the reading companion. Sarvam handles chat, embeddings, speech-to-text, and text-to-speech. Qdrant Cloud stores and retrieves the 768-dimensional `embeddinggemma-2` vectors; PostgreSQL stores accounts, sessions and optional voice recordings.

[Feature and integration overview](../README.md#sarvam-products-used) · [Reading scope results](evaluation/README.md#live-permission-replay)

## Start the API

From the repository root, run `make setup`, configure the ignored root `.env` from [the template](../.env.example), then `make be`. PostgreSQL starts first. FastAPI applies the reader account schema at startup and creates voice tables only when stored voice sessions are enabled. Check [health](http://localhost:8000/health) and the [interactive API](http://localhost:8000/docs). Use `make restart` after changing server settings or rebuilding the container.

For a local Python process, use Python 3.14 or later and uv. For accounts and optional stored voice sessions, point `DATABASE_URL` at a running PostgreSQL instance reachable from the host. Compose uses `db` inside its network. From this directory run:

```sh
uv sync
uv run --env-file ../.env uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

## Configuration

- `SARVAM_API_KEY` authorizes the reader integrations listed in the [product table](../README.md#sarvam-products-used). The sample environment sets models, voice and language. `SARVAM_GATE=prism` enables the default evidence check. Uncertain decisions receive a second review requiring matching quotes. Provider failures at this check request permission.
- `QDRANT_URL`, `QDRANT_API_KEY` and `QDRANT_COLLECTION` select the semantic index. PostgreSQL holds account and optional voice-session records. Signed-in reading state, notes and highlights sync to PostgreSQL. Chat history and personal files remain in the browser.
- The optional [Voice Agents settings](../README.md#voice-agents) enable a deployed tutor. The workspace and app IDs must match the server configuration. Only the backend signs the temporary connection.

## Routes and data

| Route | Responsibility |
|---|---|
| `POST /auth/signup`, `POST /auth/verify` | [Email verification and account creation](../README.md#reader-accounts-and-email). |
| `POST /auth/progress` | Exchange authenticated [progress deltas](../README.md#reading-progress-across-devices). Send the account UUID, last applied revision and changed keys. Server returns unseen keys, including conflicts to merge and retry. |
| `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | Email or username login, current account, and session revocation. |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | Recovery via a single-use email link. A reset revokes every session and other outstanding links. |
| `GET /books/uploads`, `POST /books/parse` | [Personal books](../README.md#personal-books). The switch defaults to off. Send a multipart `file` when enabled. The API returns metadata, chapters and selectable text without adding to the shared index. |
| `GET /books/ostep/{slug}`, `GET /books/ostep/{slug}/pages/{number}` | Page count, aspect ratio, page image and selectable words. PDF pages are numbered from one and word offsets from zero. |
| `POST /chat` | Streams metadata, source locations and answer tokens. A selected excerpt supplies its own context. Otherwise, the server restricts hybrid search to eligible chapters unless the reader grants one full-book search. |
| `POST /study`, `POST /reader/recall` | Generate quiz or revision cards for eligible chapters and check an editable recall answer. |
| `POST /reader/paper/explain` | Explain a supplied paper passage (up to 2,000 characters) or answer a question (up to 500 characters) from those lines. The browser handles photo recognition. |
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

## Account checks

Use `TEST_ACCOUNTS_DATABASE_URL` with a disposable PostgreSQL database to run `python -m unittest discover -s tests -p test_accounts.py`. These tests create and drop their own schema and mock outbound mail. The browser sends credentials with account requests. POST requests require the configured `WEB_ORIGIN` and `X-Reader-Request: 1`.

Email links expire after 20 minutes. The server stores only digests of email tokens and seven-day session cookies. PostgreSQL stores account identities and Argon2id password hashes. For SMTP use port 587 with STARTTLS or 465 with implicit TLS. For a local test inbox only, set `SMTP_HOST` to localhost, 127.0.0.1 or mailpit, supply its port and `SMTP_FROM`, and keep the SMTP credentials empty.
