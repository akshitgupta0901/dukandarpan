/**
 * The homepage's live numbers: how many searches are tracked, rank checks stored and shops watched.
 * Three COUNTs over stored rows, never a search, so loading them costs no credits. Demo rows
 * (queries.is_demo) are left out, and so are stopped searches (queries.archived_at) from "searches
 * tracked" and "shops watched": a shop counts only while at least one live search tracks it. Checks
 * already stored still count. Returns null whenever the numbers can't be shown honestly: no
 * DATABASE_URL, the database is unreachable or slow, or there is nothing tracked yet. The page then
 * hides the strip instead of showing zeros.
 */
import { sql as defaultSql } from "./db.mjs";

export const STATS_TIMEOUT_MS = 4000;

function toCount(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/**
 * @param {{ sql?: Function, env?: object, timeoutMs?: number }} [deps] injectable for tests
 * @returns {Promise<null | { searches: number, checks: number, shops: number }>}
 */
export async function loadLandingStats({ sql = defaultSql, env = process.env, timeoutMs = STATS_TIMEOUT_MS } = {}) {
  if (!env.DATABASE_URL) return null;
  let timer;
  try {
    const query = sql`
      SELECT
        (SELECT count(*) FROM queries q WHERE q.is_demo = false AND q.archived_at IS NULL) AS "searches",
        (SELECT count(*) FROM snapshots s JOIN queries q ON q.id = s.query_id WHERE q.is_demo = false) AS "checks",
        (SELECT count(DISTINCT t.business_id) FROM tracking t JOIN queries q ON q.id = t.query_id
          WHERE q.is_demo = false AND q.archived_at IS NULL) AS "shops"
    `;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("landing stats timed out")), timeoutMs);
    });
    const rows = await Promise.race([query, timeout]);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return null;
    const stats = { searches: toCount(row.searches), checks: toCount(row.checks), shops: toCount(row.shops) };
    if (Object.values(stats).some((v) => v === null)) return null;
    if (stats.searches === 0 || stats.checks === 0) return null;
    return stats;
  } catch (err) {
    console.warn(`[landing-stats] hidden: ${err.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
