/**
 * The homepage's "Check your shop" box is a plain GET form to /dashboard?business=...&query=...
 * (it works without JavaScript). The dashboard reads those parameters here and pre-fills the Add Query
 * form with them. Nothing is searched: the owner still presses "Add query" there.
 *
 * Pure, no I/O. Accepts a URLSearchParams, a query string ("?a=b") or a plain object.
 */
export const TRACK_FIELD_MAX = 120;

const NOT_A_PLACE = new Set(["me", "me now", "here", "my area", "my location"]);

function clean(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.slice(0, TRACK_FIELD_MAX).trim();
}

function read(params, key) {
  if (params == null) return "";
  if (typeof params === "string") return new URLSearchParams(params).get(key) ?? "";
  if (typeof params.get === "function") return params.get(key) ?? "";
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * Best guess at the category and place in a search like "sweet shop in Rohtak" (split at the last
 * " in ", " near " or " at "). Empty strings when there is no clear place, e.g. "cafe near me".
 */
export function splitSearch(query) {
  const q = clean(query);
  const m = /^(.*\S)\s+(?:in|near|at)\s+(.+)$/i.exec(q);
  if (!m) return { category: "", location: "" };
  const location = m[2].trim();
  if (NOT_A_PLACE.has(location.toLowerCase())) return { category: "", location: "" };
  return { category: m[1].trim().toLowerCase(), location };
}

/**
 * @returns {null | { business: string, query: string, category: string, location: string }}
 *   null unless both the shop name and the search are there after trimming.
 */
export function parseTrackParams(params) {
  const business = clean(read(params, "business"));
  const query = clean(read(params, "query"));
  if (!business || !query) return null;
  return { business, query, ...splitSearch(query) };
}
