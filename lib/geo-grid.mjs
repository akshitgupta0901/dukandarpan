/**
 * Geo-grid scan maths (pure, no I/O): where the grid points are, what a scan costs, which
 * options are allowed, and how a finished scan is summarised.
 *
 * A scan checks the map rank of a business from a square grid of points around the tracked
 * query's location, because rank changes block by block. Row 0 is the northern edge and column 0
 * the western edge. `radiusM` is the distance from the centre to the edge of the grid, so the grid
 * covers 2 x radiusM on each side.
 */
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

export const GRID_SIZES = [3, 5, 7];
export const DEFAULT_GRID_SIZE = 5;
export const DEFAULT_RADIUS_M = 1500;
export const MIN_RADIUS_M = 500;
export const MAX_RADIUS_M = 10000;

const METERS_PER_DEGREE_LAT = 111320;

export class GeoGridError extends Error {
  constructor(message) {
    super(message);
    this.name = "GeoGridError";
  }
}

/** Search credits one scan costs: one map search per grid point. */
export function gridCredits(size) {
  return size * size;
}

/** The sizes the UI offers, with what each one costs. */
export function gridSizeOptions() {
  return GRID_SIZES.map((size) => ({ size, credits: gridCredits(size) }));
}

/** Blank values fall back to the defaults; anything else outside the allowed set throws a GeoGridError. */
export function validateGridOptions({ size, radiusM } = {}) {
  const sizeValue = size === undefined || size === null || size === "" ? DEFAULT_GRID_SIZE : Number(size);
  if (!GRID_SIZES.includes(sizeValue)) {
    throw new GeoGridError(`size must be one of: ${GRID_SIZES.join(", ")}`);
  }
  const radiusValue = radiusM === undefined || radiusM === null || radiusM === "" ? DEFAULT_RADIUS_M : Number(radiusM);
  if (!Number.isInteger(radiusValue) || radiusValue < MIN_RADIUS_M || radiusValue > MAX_RADIUS_M) {
    throw new GeoGridError(`radiusM must be a whole number from ${MIN_RADIUS_M} to ${MAX_RADIUS_M}`);
  }
  return { size: sizeValue, radiusM: radiusValue };
}

/** Distance in metres between two neighbouring grid points. */
export function gridSpacingM({ size, radiusM }) {
  return (2 * radiusM) / (size - 1);
}

/** The map zoom to search at: closer points need a tighter view so each point sees its own surroundings. */
export function zoomForSpacing(spacingM) {
  if (spacingM <= 500) return 16;
  if (spacingM <= 1000) return 15;
  if (spacingM <= 2500) return 14;
  return 13;
}

/**
 * The grid points, row by row from the north-west corner. The middle point of an odd-sized grid is
 * exactly the centre. Longitude spacing is widened with the latitude so the grid is square on the ground.
 * @returns {Array<{ row: number, col: number, lat: number, lng: number }>}
 */
export function buildGridPoints({ lat, lng, size, radiusM }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new GeoGridError("lat and lng must be numbers");
  if (Math.abs(lat) > 85) throw new GeoGridError("scans are not supported this close to the poles");
  const { size: n, radiusM: r } = validateGridOptions({ size, radiusM });
  const step = gridSpacingM({ size: n, radiusM: r });
  const dLat = 1 / METERS_PER_DEGREE_LAT;
  const dLng = 1 / (METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180));
  const half = (n - 1) / 2;
  const points = [];
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const northMeters = (half - row) * step;
      const eastMeters = (col - half) * step;
      points.push({
        row,
        col,
        lat: round6(lat + northMeters * dLat),
        lng: round6(lng + eastMeters * dLng),
      });
    }
  }
  return points;
}

const round6 = (n) => Math.round(n * 1e6) / 1e6;

/** How a point's rank is grouped for the heatmap legend and the summary. */
export function positionBand(point) {
  if (point.failed) return "failed";
  if (!point.found || !Number.isInteger(point.position) || point.position > MAPS_RESULTS_LIMIT) return "none";
  if (point.position <= 3) return "top3";
  if (point.position <= 10) return "top10";
  return "top20";
}

/**
 * Numbers for the summary line above the heatmap. Failed points (the search errored) are left out of
 * every percentage, so a partly failed scan never reads as "not ranking" there.
 */
export function summarizeGrid(points) {
  const counts = { top3: 0, top10: 0, top20: 0, none: 0, failed: 0 };
  const ranks = [];
  for (const p of points) {
    const band = positionBand(p);
    counts[band] += 1;
    if (band === "top3" || band === "top10" || band === "top20") ranks.push(p.position);
  }
  const measured = points.length - counts.failed;
  const pct = (n) => (measured > 0 ? Math.round((n / measured) * 100) : null);
  return {
    total: points.length,
    measured,
    failed: counts.failed,
    top3: counts.top3,
    top10: counts.top3 + counts.top10,
    ranked: ranks.length,
    notRanked: counts.none,
    top3Pct: pct(counts.top3),
    top10Pct: pct(counts.top3 + counts.top10),
    rankedPct: pct(ranks.length),
    averagePosition: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null,
    bestPosition: ranks.length ? Math.min(...ranks) : null,
    worstPosition: ranks.length ? Math.max(...ranks) : null,
  };
}

/** One plain sentence for the summary, or null when nothing was measured. */
export function describeSummary(summary) {
  if (!summary || summary.measured === 0) return null;
  const parts = [`In the top 3 at ${summary.top3} of ${summary.measured} points (${summary.top3Pct}%)`];
  parts.push(
    summary.ranked > 0
      ? `ranked somewhere in the top ${MAPS_RESULTS_LIMIT} at ${summary.rankedPct}%`
      : `not in the top ${MAPS_RESULTS_LIMIT} at any point`
  );
  let text = `${parts.join(", ")}.`;
  if (summary.failed > 0) text += ` ${summary.failed} point${summary.failed === 1 ? "" : "s"} could not be checked.`;
  return text;
}
