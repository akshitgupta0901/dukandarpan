/**
 * The rank line on the landing page (pure, no imports, safe for the browser): rank 1 at the top, the
 * bottom is "not in the top 20", and a missing rank is drawn at the bottom.
 */
export const WORST_RANK = 21; // "not in the top 20" is drawn one step below rank 20
export const SPARK_WIDTH = 300;
export const SPARK_HEIGHT = 175;

/** @returns {{ d: string, first: {x:number,y:number}|null, last: {x:number,y:number}|null }} an SVG path and its end points */
export function sparklinePath(values, { width = SPARK_WIDTH, height = SPARK_HEIGHT, pad = 6 } = {}) {
  if (!values.length) return { d: "", first: null, last: null };
  const step = values.length > 1 ? (width - 2 * pad) / (values.length - 1) : 0;
  const points = values.map((v, i) => {
    const rank = v === null || v === undefined ? WORST_RANK : Math.min(Math.max(v, 1), WORST_RANK);
    return { x: round(pad + i * step), y: round(pad + ((rank - 1) / (WORST_RANK - 1)) * (height - 2 * pad)) };
  });
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return { d, first: points[0], last: points[points.length - 1] };
}

const round = (n) => Math.round(n * 100) / 100;
