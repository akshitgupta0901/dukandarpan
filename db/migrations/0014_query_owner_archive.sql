-- Step 14: managing searches without a login. owner_key_hash is the SHA-256 hash of a random key handed
-- out once, when the search is added; whoever holds the key (kept in that browser) can edit or archive the
-- search. archived_at hides a search from the dashboard and stops it being searched. Nothing is deleted.
-- Both are NULL for every existing search: no key yet (see npm run query:claim) and not archived.
ALTER TABLE queries ADD COLUMN IF NOT EXISTS owner_key_hash TEXT;
ALTER TABLE queries ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_queries_archived_at ON queries (archived_at);
