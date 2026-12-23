/**
 * Rank -> how it is shown (pure). The one place that decides how a rank is marked, so the business table,
 * the Share of Voice card, the local grid and the homepage all agree.
 *
 *   tone      band   meaning
 *   gold      top    #1
 *   green     top    #2 to #3
 *   amber     mid    #4 to #10
 *   neutral   low    #11 to #20
 *   crimson   none   not ranking ("Not in top 20" on the map, "Not ranking organically" in regular results)
 *   muted     none   never looked up, so nothing is claimed about it ("Waiting for the first check" on the map)
 *
 * The tone names are historical (the grid and the homepage key off them). What is drawn is restrained: the rank
 * as a number, top 3 in stronger ink, and in the heatmap one clay colour whose strength is the band (darker
 * means better). Colour is never the only signal: every rank has a text label.
 */
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

export const TONES = ["gold", "green", "amber", "neutral", "crimson", "muted"];

/** Clay strength per tone, shared by the dashboard heatmap, the 3D pillars and the homepage grid. */
export const TONE_BAND = { gold: "top", green: "top", amber: "mid", neutral: "low", crimson: "none", muted: "none" };

const isRank = (n) => Number.isInteger(n) && n >= 1;

/**
 * @param {{ position?: number|null, checked?: boolean, kind?: "map"|"organic" }} input
 *   `checked: false` means the thing was never looked up (not the same as "not ranking").
 * @returns {{ tone: string, band: "top"|"mid"|"low"|"none", label: string, value: number|null, top3: boolean }}
 *   `value` is the rank when there is one; `top3` marks #1 to #3.
 */
export function rankBadge({ position, checked = true, kind = "map" } = {}) {
  if (!checked) {
    const label = kind === "organic" ? "Not checked yet" : "Waiting for the first check";
    return { tone: "muted", band: "none", label, value: null, top3: false };
  }

  if (!isRank(position) || position > MAPS_RESULTS_LIMIT) {
    const label = kind === "organic" ? "Not ranking organically" : `Not in top ${MAPS_RESULTS_LIMIT}`;
    return { tone: "crimson", band: "none", label, value: null, top3: false };
  }

  const tone = position === 1 ? "gold" : position <= 3 ? "green" : position <= 10 ? "amber" : "neutral";
  return { tone, band: TONE_BAND[tone], label: `#${position}`, value: position, top3: position <= 3 };
}

/** The map rank from the project's tri-state `found` (true = ranking, false = not in the top 20, null = never checked). */
export function mapRankBadge({ found, position }) {
  if (found === true) return rankBadge({ position, kind: "map" });
  if (found === false) return rankBadge({ position: null, kind: "map" });
  return rankBadge({ checked: false, kind: "map" });
}

/** The organic rank; `checked` is whether any check ever ran the organic search. */
export function organicRankBadge({ checked, position }) {
  return rankBadge({ position, checked: Boolean(checked), kind: "organic" });
}
