/**
 * Reads alerts for the Alerts section and the Overview's alert tile (lib/alerts-feed.mjs has the pure paging
 * parts). Stored data only: no search, no credits. `sql` is injectable so tests can pass a double.
 */
import { sql as defaultSql } from "./db.mjs";
import { DEFAULT_LIMIT, buildPage } from "./alerts-feed.mjs";

/**
 * A page of alerts, newest first, filtered by business and/or category, starting after `cursor`.
 * Every filter is optional; a NULL parameter switches its condition off, so this is one fixed statement.
 */
export async function loadAlertsPage({ limit = DEFAULT_LIMIT, businessId = null, category = null, cursor = null, since = null } = {}, { sql = defaultSql } = {}) {
  const rows = await sql`
    SELECT
      a.id,
      a.alert_type AS "alertType",
      a.message,
      a.competitor_name AS "competitorName",
      a.previous_position AS "previousPosition",
      a.new_position AS "newPosition",
      a.telegram_sent AS "telegramSent",
      a.telegram_error AS "telegramError",
      a.created_at AS "createdAt",
      to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt",
      b.id AS "businessId",
      b.name AS "businessName",
      b.category,
      q.query_text AS "queryText",
      q.is_demo AS "isDemo"
    FROM alerts a
    JOIN businesses b ON b.id = a.business_id
    JOIN queries q ON q.id = a.query_id
    WHERE q.archived_at IS NULL -- alerts of stopped searches are hidden, under every filter and in every count
      AND (${businessId}::int IS NULL OR a.business_id = ${businessId}::int)
      AND (${category}::text IS NULL OR b.category = ${category}::text)
      AND (${since}::timestamptz IS NULL OR a.created_at >= ${since}::timestamptz)
      AND (${cursor?.at ?? null}::timestamptz IS NULL OR (a.created_at, a.id) < (${cursor?.at ?? null}::timestamptz, ${cursor?.id ?? null}::int))
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT ${limit + 1}
  `;
  return buildPage(rows, limit);
}

/** How many alerts match (the overview tile: one business, since a time), counted on the server. */
export async function countAlerts({ businessId = null, category = null, since = null } = {}, { sql = defaultSql } = {}) {
  const [row] = await sql`
    SELECT count(*)::int AS "count"
    FROM alerts a
    JOIN businesses b ON b.id = a.business_id
    JOIN queries q ON q.id = a.query_id
    WHERE q.archived_at IS NULL -- alerts of stopped searches are hidden, under every filter and in every count
      AND (${businessId}::int IS NULL OR a.business_id = ${businessId}::int)
      AND (${category}::text IS NULL OR b.category = ${category}::text)
      AND (${since}::timestamptz IS NULL OR a.created_at >= ${since}::timestamptz)
  `;
  return Number(row?.count ?? 0);
}
