-- One record per reader setting or piece of book state. Never store imported documents here.
CREATE TABLE reader_progress (
    account_id uuid NOT NULL REFERENCES reader_accounts(id) ON DELETE CASCADE,
    key text NOT NULL,
    revision bigint NOT NULL,
    payload text NOT NULL,
    PRIMARY KEY (account_id, key)
);
CREATE INDEX reader_progress_changes ON reader_progress (account_id, revision);
