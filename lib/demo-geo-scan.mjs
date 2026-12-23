/**
 * Demo-mode geo-grid scan: a made-up scan of the demo hero business, so the "Local grid" card is
 * populated without spending any search credits. PURE and deterministic (seeded, no Math.random),
 * like lib/demo-data.mjs; db/seed-demo.mjs stores it with is_demo = true.
 *
 * The story it tells: the hero is strong around the middle of the area (about #3) and fades toward
 * the east and the south, where it drops out of the top 20 in the far south-east corner. Two weeks
 * earlier (generateDemoScanHistory) it was a couple of places weaker in the west and the middle but a
 * little stronger in the far east, so "Compare with" shows a mixed, real-looking change.
 */
import { buildGridPoints, validateGridOptions } from "./geo-grid.mjs";
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";
import { TOP_LISTINGS_STORED } from "./geo-scan.mjs";

export const DEMO_SCAN_SEED = 20261103;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The hero's rank at one grid cell, or null when it is not in the top 20 there. */
function heroPositionAt({ row, col, size, rng, drift = 0 }) {
  const mid = (size - 1) / 2;
  const x = (col - mid) / mid; // -1 west .. +1 east
  const y = (row - mid) / mid; // -1 north .. +1 south
  const distance = Math.hypot(x + 0.2, y + 0.1); // strongest just north-west of the middle
  const shift = typeof drift === "function" ? drift({ x, y }) : drift;
  const raw = 1.2 + distance * 5.5 + Math.max(0, x) * 6 + Math.max(0, y) * 5.5 + (rng() * 2 - 1) + shift;
  const position = Math.max(1, Math.round(raw));
  return position > MAPS_RESULTS_LIMIT ? null : position;
}

/**
 * @param {{ center: {lat:number,lng:number}, listings: Array, heroName: string, size?: number, radiusM?: number, seed?: number, drift?: number | ((at: {x:number,y:number}) => number) }} input
 *   `listings` are the local_results of a demo maps response; the hero is picked out by name and the rest are rivals.
 *   `drift` adds places to the hero's rank: a number for everywhere, or ({ x, y }) => number with x and y from
 *   -1 (west, north) to +1 (east, south), for an earlier scan that differed by area.
 * @returns {{ center, size, radiusM, points: Array<{row,col,lat,lng,position,found,failed,top}> }}
 */
export function generateDemoGeoScan({ center, listings, heroName, size = 5, radiusM = 1500, seed = DEMO_SCAN_SEED, drift = 0 }) {
  const options = validateGridOptions({ size, radiusM });
  const hero = listings.find((l) => l.title === heroName) ?? { title: heroName, rating: 4.0, reviews: 14 };
  const rivals = listings
    .filter((l) => l.title !== heroName)
    .sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0));

  const points = buildGridPoints({ lat: center.lat, lng: center.lng, ...options }).map((p) => {
    const rng = mulberry32(seed + p.row * 31 + p.col * 131);
    const position = heroPositionAt({ row: p.row, col: p.col, size: options.size, rng, drift });

    // The first few listings seen from this point: the rivals (a little different in each cell) with
    // the hero slotted in at its rank when that is in the top few.
    const offset = (p.row + p.col * 2) % 3;
    let next = offset;
    const top = [];
    for (let rank = 1; rank <= TOP_LISTINGS_STORED; rank++) {
      const entry = rank === position ? hero : rivals[next++ % rivals.length];
      top.push({
        position: rank,
        title: entry.title,
        rating: typeof entry.rating === "number" ? entry.rating : null,
        reviews: typeof entry.reviews === "number" ? entry.reviews : null,
      });
    }

    return { ...p, position, found: position !== null, failed: false, top };
  });

  return { center, size: options.size, radiusM: options.radiusM, points };
}

export const DEMO_SCAN_GAP_DAYS = 14;
// Two weeks earlier: about 2 places weaker in the west and the middle, about 2 places stronger in the far east.
const EARLIER_DRIFT = ({ x }) => 2.2 - 4.4 * Math.max(0, x);
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The demo's two stored scans, oldest first: one two weeks before `endTime`, a few places weaker, and the
 * latest at `endTime`. Same grid, centre and area, so they can be compared.
 * @returns {Array<{ createdAt: string, scan: ReturnType<typeof generateDemoGeoScan> }>}
 */
export function generateDemoScanHistory({ center, listings, heroName, endTime }) {
  const end = new Date(endTime).getTime();
  return [
    { createdAt: new Date(end - DEMO_SCAN_GAP_DAYS * DAY_MS).toISOString(), scan: generateDemoGeoScan({ center, listings, heroName, seed: DEMO_SCAN_SEED + 1, drift: EARLIER_DRIFT }) },
    { createdAt: new Date(end).toISOString(), scan: generateDemoGeoScan({ center, listings, heroName }) },
  ];
}
