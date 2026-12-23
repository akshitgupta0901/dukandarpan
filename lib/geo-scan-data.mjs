/**
 * What the "Local grid" card needs: the latest stored geo-grid scan for a business, shaped for the UI,
 * plus the options and cooldown for starting a new one. Reads only stored data: it never runs a
 * search, so loading it costs no credits. `sql` and `now` are injectable for tests.
 *
 * The scan shown is the newest one, real or demo, unless a scan id is asked for (the scan picker). The
 * cooldown is measured from the newest REAL scan, because demo data is never searched. listGeoScans gives
 * the picker every stored scan for the business.
 */
import { sql as defaultSql } from "./db.mjs";
import {
  gridSizeOptions,
  DEFAULT_GRID_SIZE,
  DEFAULT_RADIUS_M,
  MIN_RADIUS_M,
  MAX_RADIUS_M,
  positionBand,
  summarizeGrid,
  describeSummary,
} from "./geo-grid.mjs";
import { scanCooldownRemainingMs } from "./scan-wait.mjs";
import { scanListItem } from "./geo-scan-compare.mjs";
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

/** Pure: turns database rows into the object the API returns. */
export function buildGeoScanView({ business, queryText, isDemo, scanRow, pointRows, lastScanAt }, { now = Date.now() } = {}) {
  let scan = null;
  if (scanRow) {
    const points = (pointRows ?? []).map((p) => ({
      row: p.row,
      col: p.col,
      lat: p.lat,
      lng: p.lng,
      position: p.failed ? null : p.position,
      found: Boolean(p.found) && !p.failed,
      failed: Boolean(p.failed),
      band: positionBand({ position: p.position, found: p.found, failed: p.failed }),
      top: Array.isArray(p.top) ? p.top : [],
    }));
    const summary = summarizeGrid(points);
    scan = {
      id: scanRow.id,
      createdAt: new Date(scanRow.createdAt).toISOString(),
      gridSize: scanRow.gridSize,
      radiusM: scanRow.radiusM,
      centerLat: scanRow.centerLat,
      centerLng: scanRow.centerLng,
      isDemo: Boolean(scanRow.isDemo),
      summary,
      summaryText: describeSummary(summary),
      points,
    };
  }
  const cooldownRemainingMs = isDemo ? 0 : scanCooldownRemainingMs(lastScanAt, now);
  return {
    business: { id: business.id, name: business.name },
    queryText,
    isDemo: Boolean(isDemo),
    canScan: !isDemo && cooldownRemainingMs === 0,
    cooldownRemainingMs,
    options: {
      sizes: gridSizeOptions(),
      defaultSize: DEFAULT_GRID_SIZE,
      defaultRadiusM: DEFAULT_RADIUS_M,
      minRadiusM: MIN_RADIUS_M,
      maxRadiusM: MAX_RADIUS_M,
    },
    scan,
  };
}

/**
 * @returns {Promise<{ kind: "no_business" } | { kind: "untracked", business: object } | { kind: "ok", view: object }>}
 */
export async function loadGeoScan(businessId, { sql = defaultSql, now = Date.now(), scanId = null } = {}) {
  const [business] = await sql`SELECT id, name FROM businesses WHERE id = ${businessId}`;
  if (!business) return { kind: "no_business" };

  const [tracked] = await sql`
    SELECT q.query_text AS "queryText", COALESCE(q.is_demo, false) AS "isDemo"
    FROM tracking t
    JOIN queries q ON q.id = t.query_id
    WHERE t.business_id = ${businessId}
    ORDER BY t.query_id
    LIMIT 1
  `;
  if (!tracked) return { kind: "untracked", business };

  // A scan asked for by id must belong to this business; otherwise it is "no such scan", never another business's.
  const [scanRow] =
    scanId === null
      ? await sql`
          SELECT id, grid_size AS "gridSize", radius_m AS "radiusM", center_lat AS "centerLat",
                 center_lng AS "centerLng", is_demo AS "isDemo", created_at AS "createdAt"
          FROM geo_scans
          WHERE business_id = ${businessId}
          ORDER BY created_at DESC, id DESC
          LIMIT 1
        `
      : await sql`
          SELECT id, grid_size AS "gridSize", radius_m AS "radiusM", center_lat AS "centerLat",
                 center_lng AS "centerLng", is_demo AS "isDemo", created_at AS "createdAt"
          FROM geo_scans
          WHERE business_id = ${businessId} AND id = ${scanId}
        `;
  if (scanId !== null && !scanRow) return { kind: "no_scan", business };

  let pointRows = [];
  if (scanRow) {
    pointRows = await sql`
      SELECT row_idx AS "row", col_idx AS "col", lat, lng, position, found, failed, top_json AS "top"
      FROM geo_scan_points
      WHERE scan_id = ${scanRow.id}
      ORDER BY row_idx, col_idx
    `;
  }

  const [last] = await sql`
    SELECT max(created_at) AS "lastScanAt" FROM geo_scans WHERE business_id = ${businessId} AND is_demo = false
  `;

  return {
    kind: "ok",
    view: buildGeoScanView(
      { business, queryText: tracked.queryText, isDemo: tracked.isDemo, scanRow, pointRows, lastScanAt: last?.lastScanAt ?? null },
      { now }
    ),
  };
}

/**
 * Every stored scan for the business, newest first, for the scan picker: date, grid size, area, the share of
 * points where it is in the top 3 and its average rank where found (failed points left out of both).
 * @returns {Promise<null | Array<ReturnType<typeof scanListItem>>>} null when there is no such business.
 */
export async function listGeoScans(businessId, { sql = defaultSql } = {}) {
  const [business] = await sql`SELECT id FROM businesses WHERE id = ${businessId}`;
  if (!business) return null;
  const rows = await sql`
    SELECT
      s.id,
      s.created_at AS "createdAt",
      s.grid_size AS "gridSize",
      s.radius_m AS "radiusM",
      s.center_lat AS "centerLat",
      s.center_lng AS "centerLng",
      s.is_demo AS "isDemo",
      count(p.id) FILTER (WHERE NOT p.failed) AS "measured",
      count(p.id) FILTER (WHERE NOT p.failed AND p.found AND p.position BETWEEN 1 AND 3) AS "top3",
      avg(p.position) FILTER (WHERE NOT p.failed AND p.found AND p.position BETWEEN 1 AND ${MAPS_RESULTS_LIMIT}) AS "avgRank"
    FROM geo_scans s
    LEFT JOIN geo_scan_points p ON p.scan_id = s.id
    WHERE s.business_id = ${businessId}
    GROUP BY s.id
    ORDER BY s.created_at DESC, s.id DESC
  `;
  return rows.map(scanListItem);
}
