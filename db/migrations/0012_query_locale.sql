-- Step 12: which country and language a query's regular Google results are fetched for
-- (Google's gl and hl parameters). Every existing query keeps today's behavior: India, English.
ALTER TABLE queries ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'in';
ALTER TABLE queries ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'en';
