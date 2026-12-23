/**
 * Runs one geo-grid scan for a business: one map search per grid point (see lib/geo-grid.mjs),
 * matches the business in each result, and stores the scan (geo_scans / geo_scan_points).
 *
 * Cost: grid_size x grid_size search credits (9, 25 or 49). Because that is real money, a scan:
 *   - needs the caller to confirm the exact cost (`confirmCredits`), so it can't be triggered by accident,
 *   - is allowed once per business per 24 hours,
 *   - is refused for demo (sample) businesses, which are never searched live,
 *   - runs one scan per business at a time (per server instance).
 *
 * The grid is centred on the location of the query the business is tracked on. Points are searched
 * a few at a time. A point whose search fails is retried once, then stored as failed (never as
 * "not ranking"); if every point fails nothing is stored. Searches go through the provider layer.
 * `findTargetFn`, `searchFn`, `saveScanFn` and `now` are injectable so this can be tested offline.
 */
import { sql as defaultSql } from "./db.mjs";
import { getProvider } from "./providers/index.mjs";
import { matchBusinessRank } from "./rank-matcher.mjs";
import { mapWithConcurrency } from "./concurrency.mjs";
import { GEO_SCAN_COOLDOWN_MS, scanCooldownRemainingMs, formatScanWait } from "./scan-wait.mjs";
import {
  GeoGridError,
  validateGridOptions,
  gridCredits,
  gridSpacingM,
  zoomForSpacing,
  buildGridPoints,
  summarizeGrid,
} from "./geo-grid.mjs";

export { GEO_SCAN_COOLDOWN_MS, scanCooldownRemainingMs, formatScanWait };

export const SCAN_CONCURRENCY = 5;
export const TOP_LISTINGS_STORED = 5;
export const DEMO_SCAN_MESSAGE = "This is sample data, so live scans are turned off.";

export class GeoScanError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = "GeoScanError";
    this.status = status;
    this.extra = extra;
  }
}

/** The first few listings of a search response, trimmed to what the heatmap detail shows. */
export function compactListings(response, limit = TOP_LISTINGS_STORED) {
  const items = Array.isArray(response?.local_results) ? response.local_results : [];
  return items
    .filter((item) => typeof item?.title === "string" && Number.isInteger(item.position))
    .slice(0, limit)
    .map((item) => ({
      position: item.position,
      title: item.title,
      rating: typeof item.rating === "number" ? item.rating : null,
      reviews: typeof item.reviews === "number" ? item.reviews : null,
    }));
}

// Business ids with a scan running in this server instance (see the note in lib/check-business.mjs).
const inFlight = new Set();

async function findTarget(businessId, sql = defaultSql) {
  const [row] = await sql`
    SELECT
      b.id,
      b.name,
      t.query_id AS "queryId",
      q.query_text AS "queryText",
      q.lat,
      q.lng,
      COALESCE(q.is_demo, false) AS "isDemo",
      (q.archived_at IS NOT NULL) AS "isArchived",
      (SELECT max(g.created_at) FROM geo_scans g WHERE g.business_id = b.id AND g.is_demo = false) AS "lastScanAt"
    FROM businesses b
    LEFT JOIN tracking t ON t.business_id = b.id
    LEFT JOIN queries q ON q.id = t.query_id
    WHERE b.id = ${businessId}
    ORDER BY t.query_id
    LIMIT 1
  `;
  return row ?? null;
}

async function saveScan({ target, options, rows }, sql = defaultSql) {
  const [scan] = await sql`
    INSERT INTO geo_scans (query_id, business_id, center_lat, center_lng, grid_size, radius_m, is_demo)
    VALUES (${target.queryId}, ${target.id}, ${Number(target.lat)}, ${Number(target.lng)}, ${options.size}, ${options.radiusM}, false)
    RETURNING id, created_at AS "createdAt"
  `;
  try {
    await sql.transaction(
      rows.map(
        (r) => sql`
          INSERT INTO geo_scan_points (scan_id, row_idx, col_idx, lat, lng, position, found, failed, top_json)
          VALUES (${scan.id}, ${r.row}, ${r.col}, ${r.lat}, ${r.lng}, ${r.position}, ${r.found}, ${r.failed},
                  ${r.top ? JSON.stringify(r.top) : null}::jsonb)
        `
      )
    );
  } catch (err) {
    // Don't leave a scan with no points behind: it would use up the 24 hour cooldown for nothing.
    await sql`DELETE FROM geo_scans WHERE id = ${scan.id}`.catch(() => {});
    throw err;
  }
  return scan;
}

function defaultSearch(point, { query, zoom }) {
  return getProvider().searchMaps({ query, lat: point.lat, lng: point.lng, zoom });
}

/**
 * @param {number} businessId
 * @param {{ size?: number, radiusM?: number, confirmCredits?: number }} input
 * @returns {Promise<{ scanId: number, businessId: number, businessName: string, queryText: string,
 *   gridSize: number, radiusM: number, createdAt: string|Date, searchCalls: number, failedPoints: number, summary: object }>}
 * @throws {GeoScanError} with an HTTP-style `status` (400, 404, 409, 429 or 502)
 */
export async function runGeoScan(
  businessId,
  { size, radiusM, confirmCredits } = {},
  {
    findTargetFn = findTarget,
    searchFn = defaultSearch,
    saveScanFn = saveScan,
    now = Date.now,
    concurrency = SCAN_CONCURRENCY,
    retries = 1,
  } = {}
) {
  let options;
  try {
    options = validateGridOptions({ size, radiusM });
  } catch (err) {
    if (err instanceof GeoGridError) throw new GeoScanError(400, err.message);
    throw err;
  }
  const credits = gridCredits(options.size);

  const target = await findTargetFn(businessId);
  if (!target) throw new GeoScanError(404, `No business with id ${businessId}`);
  if (target.queryId === null || target.queryId === undefined) {
    throw new GeoScanError(409, `${target.name} isn't tracked on any query, so there is nothing to scan.`);
  }
  if (target.isDemo) throw new GeoScanError(409, DEMO_SCAN_MESSAGE);
  if (target.isArchived) throw new GeoScanError(409, "Tracking is stopped for this search, so it can't be scanned.");

  if (Number(confirmCredits) !== credits) {
    throw new GeoScanError(400, `Confirm the cost: a ${options.size} x ${options.size} scan uses ${credits} search credits.`, { credits });
  }

  const waitMs = scanCooldownRemainingMs(target.lastScanAt, now());
  if (waitMs > 0) {
    throw new GeoScanError(
      429,
      `${target.name} was scanned recently. You can run another scan in ${formatScanWait(waitMs)}.`,
      { retryAfterSeconds: Math.ceil(waitMs / 1000) }
    );
  }

  if (inFlight.has(businessId)) throw new GeoScanError(409, `A scan for ${target.name} is already running.`);
  inFlight.add(businessId);
  try {
    let points;
    try {
      points = buildGridPoints({ lat: Number(target.lat), lng: Number(target.lng), ...options });
    } catch (err) {
      if (err instanceof GeoGridError) throw new GeoScanError(409, `This query's location can't be scanned: ${err.message}`);
      throw err;
    }
    const zoom = zoomForSpacing(gridSpacingM(options));

    let searchCalls = 0;
    const results = await mapWithConcurrency(points, concurrency, async (point) => {
      let lastError = null;
      for (let attempt = 0; attempt <= retries; attempt++) {
        searchCalls++;
        try {
          const response = await searchFn(point, { query: target.queryText, zoom });
          return { point, response, error: null };
        } catch (err) {
          lastError = err;
        }
      }
      return { point, response: null, error: lastError };
    });

    const firstError = results.find((r) => r.error)?.error ?? null;
    if (results.every((r) => r.error)) {
      throw new GeoScanError(502, `The search failed: ${firstError?.message ?? "unknown error"}`);
    }

    const rows = results.map(({ point, response, error }) => {
      if (error) return { ...point, position: null, found: false, failed: true, top: null };
      const match = matchBusinessRank(response, target.name);
      return {
        ...point,
        position: match.found ? match.position : null,
        found: match.found,
        failed: false,
        top: compactListings(response),
      };
    });

    const saved = await saveScanFn({ target, options, rows });
    return {
      scanId: saved.id,
      businessId,
      businessName: target.name,
      queryText: target.queryText,
      gridSize: options.size,
      radiusM: options.radiusM,
      createdAt: saved.createdAt,
      searchCalls,
      failedPoints: rows.filter((r) => r.failed).length,
      summary: summarizeGrid(rows),
    };
  } finally {
    inFlight.delete(businessId);
  }
}
