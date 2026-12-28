-- Accounts only exist once the email link has been redeemed.
CREATE TABLE reader_accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text UNIQUE NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reader_username ON reader_accounts (lower(username));

CREATE TABLE reader_links (
    digest bytea PRIMARY KEY,
    email text NOT NULL,
    purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
    expires_at timestamptz NOT NULL
);
CREATE INDEX reader_link_owner ON reader_links (email);

CREATE INDEX reader_link_expiry ON reader_links (expires_at);

CREATE TABLE reader_sessions (
    digest bytea PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES reader_accounts(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX reader_session_owner ON reader_sessions (account_id);

CREATE INDEX reader_session_expiry ON reader_sessions (expires_at);

CREATE TABLE reader_limits (
    bucket bytea PRIMARY KEY,
    attempts integer NOT NULL,
    until_at timestamptz NOT NULL
);
CREATE INDEX reader_limits_expiry ON reader_limits (until_at);
