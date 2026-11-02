/**
 * How a geo-grid scan is shown (pure, no I/O): the text and colour of each heatmap cell, and the
 * sentence for a selected cell. Colours come from the same rank tones as the rank badges
 * (lib/rank-badge.mjs), and every cell shows its rank as text, so colour is never the only signal.
 */
import { rankBadge } from "./rank-badge.mjs";
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

/** @returns {{ tone: string, text: string, label: string }} */
export function heatmapCell(point) {
  if (point.failed) return { tone: "muted", text: "!", label: "could not be checked" };
  if (point.found && Number.isInteger(point.position) && point.position <= MAPS_RESULTS_LIMIT) {
    return { tone: rankBadge({ position: point.position }).tone, text: String(point.position), label: `rank ${point.position}` };
  }
  return { tone: "crimson", text: "–", label: `not in the top ${MAPS_RESULTS_LIMIT}` };
}

export function cellAriaLabel(point, size) {
  return `Row ${point.row + 1} of ${size}, column ${point.col + 1}: ${heatmapCell(point).label}`;
}

/** The listings seen at a point, with the business's own row flagged. */
export function listingsAtPoint(point) {
  return (point.top ?? []).map((entry) => ({ ...entry, isYou: Boolean(point.found) && entry.position === point.position }));
}

/** Names of the listings that rank above the business at a point (only as many as were stored). */
export function listingsAbove(point) {
  const limit = point.found ? point.position : Infinity;
  return (point.top ?? []).filter((entry) => entry.position < limit);
}

/** One plain sentence about a selected point. */
export function describeCell(point) {
  if (point.failed) return "This point could not be checked, so nothing is known about it.";
  const above = listingsAbove(point);
  if (!point.found) {
    return `You are not in the top ${MAPS_RESULTS_LIMIT} here.${above.length ? ` The top listings here are ${joinNames(above)}.` : ""}`;
  }
  if (point.position === 1) return "You rank #1 at this point.";
  const shown = above.length;
  const total = point.position - 1;
  const names = shown ? ` ${joinNames(above)}${shown < total ? ` and ${total - shown} more` : ""}` : "";
  return `You rank #${point.position} here. ${total} listing${total === 1 ? " ranks" : "s rank"} above you:${names || " (names not stored)"}.`;
}

function joinNames(entries) {
  const names = entries.map((e) => e.title);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "500 m" or "1.5 km". */
export function formatRadius(radiusM) {
  return radiusM >= 1000 ? `${Math.round((radiusM / 1000) * 10) / 10} km` : `${radiusM} m`;
}

export function formatCoords(lat, lng) {
  return `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`;
}

/** The radii the picker offers, in metres. All lie inside the range the API accepts. */
export const RADIUS_CHOICES = [500, 1000, 1500, 2500, 5000];
