/**
 * What the "Local grid" card needs: the latest stored geo-grid scan for a business, shaped for the UI,
 * plus the options and cooldown for starting a new one. Reads only stored data: it never runs a
 * search, so loading it costs no credits. `sql` and `now` are injectable for tests.
 *
 * The scan shown is the newest one, real or demo. The cooldown is measured from the newest REAL scan,
 * because demo data is never searched.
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
export async function loadGeoScan(businessId, { sql = defaultSql, now = Date.now() } = {}) {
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

  const [scanRow] = await sql`
    SELECT id, grid_size AS "gridSize", radius_m AS "radiusM", center_lat AS "centerLat",
           center_lng AS "centerLng", is_demo AS "isDemo", created_at AS "createdAt"
    FROM geo_scans
    WHERE business_id = ${businessId}
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `;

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
