/**
 * How a geo-grid scan is laid out as a 3D terrain (pure, no I/O, safe to import in the browser).
 * Each scanned point becomes a pillar: the better the rank there, the taller it stands, and its colour is
 * the same clay strength the flat heatmap uses (lib/rank-badge.mjs, TONE_BAND). North is "away"
 * from the viewer (row 0 at the back), east is to the right, and the grid is centred on the origin.
 */
import { heatmapCell } from "./geo-grid-view.mjs";
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";
import { TONE_BAND } from "./rank-badge.mjs";

export const PILLAR_MAX = 1.6; // height of a #1 pillar
export const PILLAR_MIN = 0.22; // height of a pillar at the last tracked rank
export const PILLAR_MISSING = 0.07; // not in the top results: a low slab
export const PILLAR_FAILED = 0.035; // could not be checked: barely raised

/** Height of the pillar for one point. Rank 1 is tallest, and every ranked point stands clearly above a missing one. */
export function pillarHeight(point) {
  if (!point || point.failed) return PILLAR_FAILED;
  const position = point.position;
  if (!point.found || !Number.isInteger(position) || position < 1 || position > MAPS_RESULTS_LIMIT) return PILLAR_MISSING;
  const t = MAPS_RESULTS_LIMIT === 1 ? 1 : 1 - (position - 1) / (MAPS_RESULTS_LIMIT - 1);
  return PILLAR_MIN + (PILLAR_MAX - PILLAR_MIN) * Math.pow(t, 1.35);
}

/**
 * @param {Array<{row:number,col:number,position:number|null,found:boolean,failed:boolean}>} points
 * @param {number} gridSize
 * @param {{ spacing?: number }} [options]
 * @returns {Array<{ key:string, row:number, col:number, x:number, z:number, height:number, tone:string, text:string, label:string, ring:number, isCenter:boolean }>}
 *   `ring` is the distance from the middle in grid steps (used to stagger the rise-in animation).
 */
export function terrainLayout(points, gridSize, { spacing = 1 } = {}) {
  const mid = (gridSize - 1) / 2;
  return (points ?? []).map((p) => {
    const cell = heatmapCell(p);
    return {
      key: `${p.row}:${p.col}`,
      row: p.row,
      col: p.col,
      x: (p.col - mid) * spacing,
      z: (p.row - mid) * spacing,
      height: pillarHeight(p),
      tone: cell.tone,
      text: /^\d+$/.test(cell.text) ? `#${cell.text}` : cell.text,
      label: cell.label,
      ring: Math.hypot(p.row - mid, p.col - mid),
      isCenter: p.row === Math.floor(mid) && p.col === Math.floor(mid),
    };
  });
}

/**
 * One clay colour at four strengths (darker means a better rank), as solid colours for the pillars. They match
 * the flat cells (.geo-cell-* in globals.css and .lp-cell-* in landing.css) on each theme's surface.
 */
export const CLAY_SHADES = {
  light: { top: "#d97757", mid: "#e9ae96", low: "#f2d9cb", none: "#e4e0d6" },
  dark: { top: "#d97757", mid: "#8f5641", low: "#4d342a", none: "#2e2c29" },
};

/** Pillar colour per rank tone and theme. */
export const TONE_COLORS = Object.fromEntries(
  Object.entries(CLAY_SHADES).map(([theme, shades]) => [theme, Object.fromEntries(Object.entries(TONE_BAND).map(([tone, band]) => [tone, shades[band]]))])
);

export function toneColor(tone, theme = "light") {
  const palette = TONE_COLORS[theme === "dark" ? "dark" : "light"];
  return palette[tone] ?? palette.muted;
}

/** The view the Local grid card opens in: 3D only when the device can run it and the visitor has not asked for less motion or picked flat before. */
export function chooseGeoView({ stored, webgl, reduceMotion, width }) {
  if (!webgl) return "flat";
  if (stored === "flat" || stored === "3d") return stored;
  if (reduceMotion) return "flat";
  return width >= 640 ? "3d" : "flat";
}

export const GEO_VIEW_STORAGE_KEY = "dukandarpan-geo-view";
