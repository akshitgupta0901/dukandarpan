/**
 * "Run check now" for one business: runs the single google_maps search for the
 * query that business is tracked on, writes snapshots, and evaluates alerts.
 *
 * Costs 2 search credits per call: the google_maps search plus the organic
 * google search that feeds Share of Voice (see lib/check-cost.mjs). A query saved
 * without a location_text skips the organic search and costs 1. The daily cron is
 * maps-only (1 credit). The search is per query, so every business tracked on that
 * query gets a fresh snapshot.
 *
 * Unlike /api/run-now (which checks every query and needs CRON_SECRET), this
 * is safe to call from the browser: it only ever touches one query, and is
 * rate-limited per business by the 1-hour cooldown (lib/check-cooldown.mjs),
 * measured from the business's latest snapshot, whether cron or a button made it.
 */
import { sql } from "./db.mjs";
import { runCheck } from "./run-check.mjs";
import { checkAndSendAlerts } from "./alerts.mjs";
import { cooldownRemainingMs, formatWait } from "./check-cooldown.mjs";
import { DEMO_LIVE_CHECK_MESSAGE, ARCHIVED_CHECK_MESSAGE } from "./demo.mjs";

export class CheckBusinessError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = "CheckBusinessError";
    this.status = status;
    this.extra = extra;
  }
}

// Query ids with a check running in this server instance. Stops a double
// click or two tabs from paying for the same search twice. Per instance only:
// two serverless instances could still overlap, so the cooldown is the real limit.
const inFlight = new Set();

async function findTarget(businessId) {
  const [row] = await sql`
    SELECT
      b.id,
      b.name,
      t.query_id AS "queryId",
      COALESCE(q.is_demo, false) AS "isDemo",
      (q.archived_at IS NOT NULL) AS "isArchived",
      (SELECT max(s.checked_at) FROM snapshots s WHERE s.business_id = b.id) AS "lastCheckedAt"
    FROM businesses b
    LEFT JOIN tracking t ON t.business_id = b.id
    LEFT JOIN queries q ON q.id = t.query_id
    WHERE b.id = ${businessId}
    ORDER BY t.query_id
    LIMIT 1
  `;
  return row ?? null;
}

export async function checkBusinessNow(
  businessId,
  { findTargetFn = findTarget, runCheckFn = runCheck, alertsFn = checkAndSendAlerts, now = Date.now } = {}
) {
  const target = await findTargetFn(businessId);
  if (!target) throw new CheckBusinessError(404, `No business with id ${businessId}`);
  if (target.queryId === null || target.queryId === undefined) {
    throw new CheckBusinessError(409, `${target.name} isn't tracked on any query, so there is nothing to check.`);
  }

  // Sample data is never searched live: no search call, no cooldown, no credit.
  if (target.isDemo) throw new CheckBusinessError(409, DEMO_LIVE_CHECK_MESSAGE);
  // A stopped ("archived") search is never searched again until its owner undoes that.
  if (target.isArchived) throw new CheckBusinessError(409, ARCHIVED_CHECK_MESSAGE);

  const waitMs = cooldownRemainingMs(target.lastCheckedAt, now());
  if (waitMs > 0) {
    throw new CheckBusinessError(
      429,
      `${target.name} was checked recently. You can run another check in ${formatWait(waitMs)}.`,
      { retryAfterSeconds: Math.ceil(waitMs / 1000) }
    );
  }

  if (inFlight.has(target.queryId)) {
    throw new CheckBusinessError(409, `A check for ${target.name} is already running.`);
  }

  inFlight.add(target.queryId);
  try {
    let result;
    try {
      result = await runCheckFn(target.queryId, { includeOrganic: true });
    } catch (err) {
      throw new CheckBusinessError(502, `The search failed: ${err.message}`);
    }

    // The check itself already succeeded; a failed alert must not turn it into an error.
    let alertsFired = 0;
    try {
      alertsFired = (await alertsFn(result.snapshots)).length;
    } catch (err) {
      console.warn(`[check-business] alert evaluation failed for query ${target.queryId}: ${err.message}`);
    }

    const mine = result.snapshots.find((s) => s.business_id === businessId);
    return {
      businessId,
      businessName: target.name,
      queryText: result.queryText,
      checkedAt: result.checkedAt,
      found: mine ? mine.found : null,
      position: mine?.found ? mine.position : null,
      snapshotCount: result.snapshots.length,
      searchCalls: result.searchCalls,
      alertsFired,
    };
  } finally {
    inFlight.delete(target.queryId);
  }
}
