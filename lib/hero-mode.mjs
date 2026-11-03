/**
 * Which hero picture the landing page shows (pure). The 3D scene is a nicety, so it is only used
 * when it can run well: a screen at least this wide, no request for reduced motion, and WebGL
 * available. Everything else gets the static illustration, which looks finished on its own.
 */
export const HERO_3D_MIN_WIDTH = 640;

/** @returns {"3d"|"static"} */
export function chooseHeroMode({ width, reduceMotion, webgl }) {
  if (reduceMotion || !webgl) return "static";
  if (!(width >= HERO_3D_MIN_WIDTH)) return "static";
  return "3d";
}
