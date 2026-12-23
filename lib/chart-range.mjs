/**
 * The rank chart's range buttons (pure): 7 days, 30 days, 90 days or All, kept in the address bar as ?range=.
 * Like the Overview tiles, a range counts back from the business's latest check, not from today, so old data
 * (the demo) still shows its last 30 days instead of an empty chart.
 */
export const RANGES = [
  { value: "7", label: "7 days", days: 7 },
  { value: "30", label: "30 days", days: 30 },
  { value: "90", label: "90 days", days: 90 },
  { value: "all", label: "All", days: null },
];
export const DEFAULT_RANGE = "30";

const DAY_MS = 24 * 60 * 60 * 1000;
// Daily checks don't land on the same second each day; a check this close to the edge of the range still counts,
// so "7 days" includes the check from a week before (the same slack as lib/overview-stats.mjs).
export const RANGE_SLACK_MS = 2 * 60 * 60 * 1000;

/** A known range value from the address bar, or the default (30 days). */
export function parseRange(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return RANGES.some((r) => r.value === v) ? v : DEFAULT_RANGE;
}

/** The query string with ?range= set (left out for the default), keeping every other parameter. */
export function withRange(search, range) {
  const p = new URLSearchParams(search ?? "");
  const r = parseRange(range);
  if (r === DEFAULT_RANGE) p.delete("range");
  else p.set("range", r);
  const text = p.toString();
  return text ? `?${text}` : "";
}

/** The history points inside the range, in their original order. "all" (or an unknown range) keeps everything. */
export function filterHistory(history, range) {
  const list = Array.isArray(history) ? history : [];
  const days = RANGES.find((r) => r.value === parseRange(range))?.days ?? null;
  if (days === null) return list;
  const times = list.map((p) => new Date(p?.checkedAt).getTime()).filter(Number.isFinite);
  if (times.length === 0) return list;
  const start = Math.max(...times) - days * DAY_MS - RANGE_SLACK_MS;
  return list.filter((p) => new Date(p?.checkedAt).getTime() >= start);
}
