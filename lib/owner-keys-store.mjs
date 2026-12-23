/**
 * The owner keys this browser holds, one per search (pure, for the browser's localStorage). The server only
 * keeps a hash of each key (lib/owner-key.mjs); the key itself lives here, in the browser that added the search.
 */
export const OWNER_KEYS_STORAGE_KEY = "dukandarpan-owner-keys";

const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** The stored JSON as { [queryId]: key }, dropping anything malformed. */
export function parseOwnerKeys(text) {
  let raw;
  try {
    raw = JSON.parse(text ?? "{}");
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, key] of Object.entries(raw)) {
    if (/^\d{1,10}$/.test(id) && typeof key === "string" && KEY_PATTERN.test(key)) out[id] = key;
  }
  return out;
}

export function withOwnerKey(keys, queryId, key) {
  if (!Number.isInteger(queryId) || queryId <= 0 || typeof key !== "string" || !KEY_PATTERN.test(key)) return keys;
  return { ...keys, [String(queryId)]: key };
}

export function ownerKeyFor(keys, queryId) {
  return keys?.[String(queryId)] ?? null;
}

/**
 * A manage link's fields (/dashboard#claim=<key>&query=<id>, from npm run query:claim). The key travels in the
 * fragment, which browsers never send to a server, so it can't end up in an access log. `?claim=` is accepted
 * too, in case someone types the link that way. Returns null when there is no valid claim.
 */
export function parseClaim(search, hash) {
  for (const text of [hash, search]) {
    const p = new URLSearchParams(String(text ?? "").replace(/^[#?]/, ""));
    const key = p.get("claim");
    const query = p.get("query");
    if (key !== null && KEY_PATTERN.test(key) && /^\d{1,10}$/.test(query ?? "") && Number(query) > 0) return { key, queryId: Number(query) };
  }
  return null;
}

/** The address without the claim fields, so the key doesn't stay in the address bar or the history. */
export function withoutClaim(search, hash) {
  const strip = (text, mark) => {
    const p = new URLSearchParams(String(text ?? "").replace(/^[#?]/, ""));
    if (!p.has("claim")) return text ?? "";
    p.delete("claim");
    p.delete("query");
    const rest = p.toString();
    return rest ? `${mark}${rest}` : "";
  };
  return { search: strip(search, "?"), hash: strip(hash, "#") };
}
