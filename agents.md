# Project Agent Notes

## Repository layout

- `frontend/` contains the Next.js application.
- `backend/` contains the FastAPI application, Sarvam integrations, and ingestion pipeline.
- Keep shared project documentation and operational files at the repository root.

## External services

- Sarvam provides chat, embeddings, speech-to-text, and text-to-speech through `SARVAM_API_KEY`.
- Qdrant Cloud provides managed vector storage and retrieval through `QDRANT_URL` and `QDRANT_API_KEY`.
- PostgreSQL is retained for voice-session metadata and audio-turn records; semantic vectors do not live in Postgres.
- Do not run ingestion or API integration tests until credentials are present. Local syntax, import, lint, and build checks should still run without credentials.

## Frontend framework guidance

This project uses a current Next.js release with potentially breaking changes. Before changing frontend code, read the relevant guide in `frontend/node_modules/next/dist/docs/` after dependencies are installed. Follow the version-specific conventions and deprecation notices.

## Post-completion task

After the project implementation is complete, review and update [HACKATHON_COMPLIANCE.md](HACKATHON_COMPLIANCE.md). Use it as the final Sarvam Year-End Hackathon compliance checklist, verify the latest submission instructions in Discord, and ensure all required items are satisfied before submitting.
