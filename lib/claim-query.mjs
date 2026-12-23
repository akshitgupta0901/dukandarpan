/**
 * npm run query:claim -- <queryId>: gives a search added before owner keys existed (or one whose key was lost)
 * a new owner key, and returns a one-time manage link. Opening the link stores the key in that browser. Any
 * earlier key for the search stops working. Demo searches can't be claimed. `sql` and `generate` are
 * injectable for tests.
 */
import { sql as defaultSql } from "./db.mjs";
import { generateOwnerKey, hashOwnerKey } from "./owner-key.mjs";

export class ClaimError extends Error {}

export const CLAIM_USAGE = "Usage: npm run query:claim -- <queryId> [--base https://your-site]";

/**
 * The script's arguments: one search id, and optionally --base <url> (before or after it).
 * @returns {{ ok: true, queryId: string, baseUrl: string|null } | { ok: false, error: string }}
 */
export function parseClaimArgs(argv) {
  const args = Array.isArray(argv) ? argv.map(String) : [];
  let baseUrl = null;
  const ids = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--base") {
      const value = args[i + 1];
      if (value === undefined || value.startsWith("--")) return { ok: false, error: `--base needs a URL. ${CLAIM_USAGE}` };
      baseUrl = value;
      i++;
    } else if (arg.startsWith("--")) {
      return { ok: false, error: `Unknown option ${arg}. ${CLAIM_USAGE}` };
    } else {
      ids.push(arg);
    }
  }
  if (ids.length === 0) return { ok: false, error: `Pass a search id. ${CLAIM_USAGE}` };
  if (ids.length > 1) return { ok: false, error: `Pass one search id at a time. ${CLAIM_USAGE}` };
  return { ok: true, queryId: ids[0], baseUrl };
}

/**
 * The manage link for a key. The key goes in the fragment (#), which browsers never send to a server, so it
 * can't end up in a server or hosting access log.
 */
export function manageLink(baseUrl, queryId, key) {
  const base = String(baseUrl ?? "").replace(/\/+$/, "");
  return `${base}/dashboard#claim=${encodeURIComponent(key)}&query=${queryId}`;
}

/** @returns {Promise<{ queryId: number, queryText: string, hadKey: boolean, link: string }>} */
export async function claimQuery(queryIdArg, { sql = defaultSql, generate = generateOwnerKey, baseUrl } = {}) {
  const queryId = /^\d{1,10}$/.test(String(queryIdArg ?? "")) ? Number(queryIdArg) : NaN;
  if (!Number.isInteger(queryId) || queryId <= 0) throw new ClaimError("Pass a search id: npm run query:claim -- <queryId>");
  const [row] = await sql`
    SELECT id, query_text AS "queryText", is_demo AS "isDemo", (owner_key_hash IS NOT NULL) AS "hadKey"
    FROM queries WHERE id = ${queryId}
  `;
  if (!row) throw new ClaimError(`No search with id ${queryId}.`);
  if (row.isDemo) throw new ClaimError("Demo searches can't be claimed: they can't be edited or stopped.");
  const key = generate();
  await sql`UPDATE queries SET owner_key_hash = ${hashOwnerKey(key)} WHERE id = ${queryId}`;
  return { queryId, queryText: row.queryText, hadKey: Boolean(row.hadKey), link: manageLink(baseUrl, queryId, key) };
}
