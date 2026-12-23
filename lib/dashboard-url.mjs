/**
 * The dashboard keeps the chosen category and business in the address bar (/dashboard?category=cafe&business=12),
 * so a link opens the same view and the back button moves between views.
 *
 * `business` has a second meaning: the homepage's "Check your shop" box sends /dashboard?business=<shop name>&query=<search>
 * to pre-fill the Add form (lib/track-params.mjs). Whenever `query` is there, `business` is a shop name, not an id.
 *
 * Pure, no I/O. Accepts a URLSearchParams, a query string ("?a=b") or a plain object.
 */

function toParams(params) {
  if (params == null) return new URLSearchParams();
  if (typeof params === "string") return new URLSearchParams(params);
  if (params instanceof URLSearchParams) return new URLSearchParams(params);
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null) out.set(key, Array.isArray(value) ? String(value[0]) : String(value));
  }
  return out;
}

/** Whether the address carries the homepage form's fields, where `business` is a shop name. */
export function isHeroLink(params) {
  return Boolean(toParams(params).get("query")?.trim());
}

/** A positive whole number written as plain digits, or null. */
function parseId(value) {
  const text = String(value ?? "").trim();
  if (!/^\d{1,15}$/.test(text)) return null;
  const id = Number(text);
  return id > 0 ? id : null;
}

/**
 * @returns {{ category: string|null, businessId: number|null }}
 *   category is the trimmed text or null; businessId is null when missing, not a positive integer,
 *   or when the address is a homepage-form link (then `business` is a shop name).
 */
export function parseDashboardParams(params) {
  const p = toParams(params);
  const category = p.get("category")?.trim() || null;
  const businessId = isHeroLink(p) ? null : parseId(p.get("business"));
  return { category, businessId };
}

/**
 * The query string ("?..." or "") for a view. Other parameters already in `current` are kept, except the homepage
 * form's `query` and `business` (shop name): once a view is chosen, `business` means the id.
 */
export function buildDashboardSearch(current, { category, businessId } = {}) {
  const p = toParams(current);
  if (isHeroLink(p)) {
    p.delete("query");
    p.delete("business");
  }
  const cat = String(category ?? "").trim();
  if (cat) p.set("category", cat);
  else p.delete("category");
  const id = parseId(businessId);
  if (id !== null && cat) p.set("business", String(id));
  else p.delete("business");
  const text = p.toString();
  return text ? `?${text}` : "";
}
