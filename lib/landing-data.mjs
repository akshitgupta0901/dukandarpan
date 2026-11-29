/**
 * The numbers for the landing page's demo strip, built from the same generated demo data the
 * dashboard's Demo tab uses (lib/demo-data.mjs, lib/demo-geo-scan.mjs). Pure and deterministic: a fixed
 * end date, so the page renders the same every time and nothing here is real or live.
 */
import { generateDemoData, HERO_NAME } from "./demo-data.mjs";
import { generateDemoGeoScan } from "./demo-geo-scan.mjs";
import { heatmapCell } from "./geo-grid-view.mjs";
import { summarizeGrid } from "./geo-grid.mjs";
import { sparklinePath, SPARK_WIDTH, SPARK_HEIGHT } from "./sparkline.mjs";

export { sparklinePath, SPARK_WIDTH, SPARK_HEIGHT };


export const LANDING_DEMO_END = "2026-11-03T00:00:00.000Z";
export function buildLandingDemo() {
  const data = generateDemoData({ endDate: LANDING_DEMO_END });
  const ranks = data.days.map((day) => day.snapshots.find((s) => s.businessName === HERO_NAME)?.position ?? null);
  const found = ranks.filter((r) => r !== null);
  const scan = generateDemoGeoScan({
    center: { lat: data.query.lat, lng: data.query.lng },
    listings: data.days[data.days.length - 1].payload.local_results,
    heroName: HERO_NAME,
  });
  const start = ranks[0];
  const current = ranks[ranks.length - 1];
  return {
    businessName: HERO_NAME,
    queryText: data.query.queryText,
    days: ranks.length,
    ranks,
    startRank: start,
    currentRank: current,
    placesGained: start !== null && current !== null ? start - current : null,
    bestRank: found.length ? Math.min(...found) : null,
    spark: sparklinePath(ranks, { width: SPARK_WIDTH, height: SPARK_HEIGHT }),
    grid: {
      size: scan.size,
      cells: scan.points.map((p) => ({ row: p.row, col: p.col, position: p.position, found: p.found, failed: p.failed, ...heatmapCell(p) })),
      summary: summarizeGrid(scan.points),
    },
  };
}
