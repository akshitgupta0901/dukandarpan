/**
 * Scan history and compare for the Local grid card (pure, no I/O).
 *
 * scanListItem: one stored scan as the picker shows it (date, grid size, area, share of points in the top 3,
 * average rank where found). compareScans: how the business moved at each point between an older and a newer
 * scan: better, same, worse, newly in the top 20, or lost. Two scans can only be compared when their points
 * line up: the same grid size, the same centre and the same area. Points that failed in either scan are left out.
 */
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

const isRank = (p) => Number.isInteger(p) && p >= 1 && p <= MAPS_RESULTS_LIMIT;
const ranked = (p) => Boolean(p?.found) && !p?.failed && isRank(p.position);

/** About 10 metres: centres closer than this are the same place (stored coordinates can differ in the last digits). */
export const SAME_CENTRE_DEGREES = 0.0001;

/**
 * @param {{ id, createdAt, gridSize, radiusM, centerLat, centerLng, isDemo, measured, top3, avgRank }} row
 *   measured: points that didn't fail; top3: of those, points ranked #1 to #3; avgRank: average rank where found.
 */
export function scanListItem(row) {
  const measured = Number(row.measured ?? 0);
  const top3 = Number(row.top3 ?? 0);
  const avg = row.avgRank === null || row.avgRank === undefined ? null : Number(row.avgRank);
  return {
    id: row.id,
    createdAt: new Date(row.createdAt).toISOString(),
    gridSize: row.gridSize,
    radiusM: row.radiusM,
    centerLat: row.centerLat,
    centerLng: row.centerLng,
    isDemo: Boolean(row.isDemo),
    top3Share: measured > 0 ? top3 / measured : null,
    avgRank: Number.isFinite(avg) ? Math.round(avg * 10) / 10 : null,
  };
}

/**
 * Whether two scans' points line up. `scan` objects need gridSize, radiusM, centerLat and centerLng.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function canCompare(a, b) {
  if (!a || !b) return { ok: false, reason: "Pick two scans to compare." };
  if (a.id !== undefined && a.id === b.id) return { ok: false, reason: "Pick a different scan to compare with." };
  if (a.gridSize !== b.gridSize) {
    return { ok: false, reason: `These scans can't be compared: one is ${a.gridSize} × ${a.gridSize} and the other ${b.gridSize} × ${b.gridSize}, so the points don't line up.` };
  }
  if (Math.abs(a.centerLat - b.centerLat) > SAME_CENTRE_DEGREES || Math.abs(a.centerLng - b.centerLng) > SAME_CENTRE_DEGREES) {
    return { ok: false, reason: "These scans can't be compared: they are centred on different places, so the points don't line up." };
  }
  if (a.radiusM !== b.radiusM) {
    return { ok: false, reason: "These scans can't be compared: they cover different areas, so the points don't line up." };
  }
  return { ok: true };
}

/** One point's change from `before` to `after` (same row and column). */
export function pointChange(before, after) {
  if (!before || !after || before.failed || after.failed) return { status: "unknown", from: null, to: null, delta: null };
  const from = ranked(before) ? before.position : null;
  const to = ranked(after) ? after.position : null;
  if (from === null && to === null) return { status: "same", from, to, delta: 0 };
  if (from === null) return { status: "new", from, to, delta: null };
  if (to === null) return { status: "lost", from, to, delta: null };
  const delta = from - to; // positive: the rank number went down, which is better
  return { status: delta > 0 ? "better" : delta < 0 ? "worse" : "same", from, to, delta };
}

const plural = (n, word) => `${n} point${n === 1 ? "" : "s"}${word ? ` ${word}` : ""}`;

/** "Better at 9 points, worse at 3." plus newly found / lost / not comparable when there are any. */
export function describeChanges(counts) {
  const parts = [`Better at ${plural(counts.better)}`, `worse at ${counts.worse}`];
  if (counts.new) parts.push(`newly in the top ${MAPS_RESULTS_LIMIT} at ${counts.new}`);
  if (counts.lost) parts.push(`lost from the top ${MAPS_RESULTS_LIMIT} at ${counts.lost}`);
  let text = `${parts.join(", ")}.`;
  if (counts.unknown) text += ` ${plural(counts.unknown)} could not be compared.`;
  return text;
}

/**
 * @param {{ points: Array }} older the scan to compare against
 * @param {{ points: Array }} newer the scan being shown
 * @returns {{ ok: false, reason: string } | { ok: true, cells: Array<{ row, col, status, from, to, delta }>, counts: object, summary: string }}
 */
export function compareScans(older, newer) {
  const check = canCompare(older, newer);
  if (!check.ok) return check;
  const before = new Map((older.points ?? []).map((p) => [`${p.row}:${p.col}`, p]));
  const counts = { better: 0, same: 0, worse: 0, new: 0, lost: 0, unknown: 0 };
  const cells = (newer.points ?? []).map((p) => {
    const change = pointChange(before.get(`${p.row}:${p.col}`), p);
    counts[change.status] += 1;
    return { row: p.row, col: p.col, ...change };
  });
  return { ok: true, cells, counts, summary: describeChanges(counts) };
}

/** What a compare cell shows, and what a screen reader hears. */
export function changeCell(change) {
  switch (change.status) {
    case "better":
      return { text: `+${change.delta}`, label: `better, #${change.from} to #${change.to}` };
    case "worse":
      return { text: `-${-change.delta}`, label: `worse, #${change.from} to #${change.to}` };
    case "new":
      return { text: "new", label: `newly in the top ${MAPS_RESULTS_LIMIT}, now #${change.to}` };
    case "lost":
      return { text: "lost", label: `lost from the top ${MAPS_RESULTS_LIMIT}, was #${change.from}` };
    case "same":
      return change.to === null
        ? { text: "0", label: `not in the top ${MAPS_RESULTS_LIMIT} either time` }
        : { text: "0", label: `same, #${change.to} both times` };
    default:
      return { text: "n/a", label: "could not be compared" };
  }
}
