-- Voice conversation sessions for Sarvam speech interactions.
CREATE TABLE IF NOT EXISTS voice_sessions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title        TEXT NOT NULL,
    voice        TEXT NOT NULL DEFAULT 'shubh_enhi_ads',
    instructions TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at     TIMESTAMPTZ
);

-- One row per spoken turn (user or assistant), stored as WAV bytes.
CREATE TABLE IF NOT EXISTS voice_turns (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id  UUID NOT NULL REFERENCES voice_sessions(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    seq         INTEGER NOT NULL,
    sample_rate INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    audio       BYTEA NOT NULL,
    transcript  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (session_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_voice_turns_session ON voice_turns (session_id, seq);
