/**
 * The Alerts section's feed (pure, safe in the browser): parameters, keyset paging and day headings. The
 * database side is lib/alerts-data.mjs.
 *
 * Paging uses a cursor on (created_at, id), newest first. Two alerts written in the same instant still have
 * different ids, so a page boundary never repeats or skips one, which an offset would do as new alerts arrive.
 */
import { formatDay } from "./format-date.mjs";

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;
export const FIRST_PAGE = 5;
export const MORE_PAGE = 10;

const DIGITS = /^\d{1,10}$/;
const MAX_INT = 2147483647; // ids are Postgres integers: anything bigger is a bad request, not a server error
const isId = (text) => DIGITS.test(text) && Number(text) >= 1 && Number(text) <= MAX_INT;

/**
 * What the Alerts list starts again from (the newest 5) for: a new filter, business or category. Under every
 * filter a change of business or category resets the list, even when the filter itself doesn't use it.
 */
export function feedResetKey(filter, businessId, category) {
  return JSON.stringify([filter, businessId ?? null, category ?? null]);
}

/**
 * "2026-12-23T03:39:01.140123Z_285": the last alert of a page, the point the next page starts after.
 * Postgres keeps microseconds and a JavaScript date only milliseconds, so the query returns the exact time as
 * text (`cursorAt`); rounding it would skip alerts written within the same millisecond.
 */
export function encodeCursor(alert) {
  if (!alert || !Number.isInteger(alert.id)) return null;
  const exact = typeof alert.cursorAt === "string" && decodeCursor(`${alert.cursorAt}_${alert.id}`) ? alert.cursorAt : null;
  const at = exact ?? (Number.isFinite(new Date(alert.createdAt).getTime()) ? new Date(alert.createdAt).toISOString() : null);
  return at ? `${at}_${alert.id}` : null;
}

/** @returns {{ at: string, id: number } | null} null for a missing or malformed cursor */
export function decodeCursor(text) {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z)_(\d{1,10})$/.exec(String(text ?? ""));
  if (!m || !Number.isFinite(Date.parse(m[1])) || !isId(m[2])) return null;
  return { at: m[1], id: Number(m[2]) };
}

/**
 * Reads the query string. Bad values are errors (400), never silently widened to "everything".
 * @returns {{ ok: true, limit: number, businessId: number|null, category: string|null, cursor: object|null, since: string|null, countOnly: boolean } | { ok: false, error: string }}
 */
export function parseAlertsParams(searchParams) {
  const p = searchParams instanceof URLSearchParams ? searchParams : new URLSearchParams(searchParams ?? "");
  // The original behaviour: a missing, zero or nonsense limit means the default; a big one is capped.
  const rawLimit = Number(p.get("limit"));
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;

  let businessId = null;
  if (p.has("businessId")) {
    if (!isId(p.get("businessId"))) return { ok: false, error: "invalid businessId" };
    businessId = Number(p.get("businessId"));
  }
  const category = p.has("category") ? p.get("category").trim() || null : null;
  if (p.has("category") && !category) return { ok: false, error: "invalid category" };

  let cursor = null;
  if (p.has("before")) {
    cursor = decodeCursor(p.get("before"));
    if (!cursor) return { ok: false, error: "invalid cursor" };
  }

  let since = null;
  if (p.has("since")) {
    const t = Date.parse(p.get("since"));
    if (!Number.isFinite(t)) return { ok: false, error: "invalid since" };
    since = new Date(t).toISOString();
  }

  return { ok: true, limit, businessId, category, cursor, since, countOnly: p.get("count") === "1" };
}

/** One page from `limit + 1` rows: the extra row only says there is more. */
export function buildPage(rows, limit) {
  const list = Array.isArray(rows) ? rows : [];
  const page = list.slice(0, limit);
  const hasMore = list.length > limit;
  const nextCursor = hasMore ? encodeCursor(page[page.length - 1]) : null;
  // cursorAt only serves the cursor; the alerts go out as before.
  return { alerts: page.map(({ cursorAt, ...alert }) => alert), hasMore, nextCursor };
}

/** Midnight at the start of a date's day, in the viewer's timezone. */
function dayStart(value) {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Alerts under small date headings ("Today", "Yesterday", "21 Dec"), in the order given (newest first).
 * @returns {Array<{ key: string, label: string, alerts: Array }>}
 */
export function groupByDay(alerts, now = Date.now()) {
  const today = dayStart(now);
  const yesterday = dayStart(today - 12 * 60 * 60 * 1000); // midday before today: safe across clock changes
  const groups = [];
  for (const alert of alerts ?? []) {
    const t = new Date(alert.createdAt).getTime();
    if (!Number.isFinite(t)) continue;
    const start = dayStart(t);
    const key = String(start);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const label = start === today ? "Today" : start === yesterday ? "Yesterday" : formatDay(t, now);
      group = { key, label, alerts: [] };
      groups.push(group);
    }
    group.alerts.push(alert);
  }
  return groups;
}

/** "9:09 am" in the viewer's timezone. */
export function formatTime(value) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "";
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
