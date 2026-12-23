/**
 * The two CSV downloads (rank history and competitors). Both read stored data only: no search, no credits.
 * `sql` is injectable so tests can pass a double.
 */
import { sql as defaultSql } from "./db.mjs";
import { toCsv, csvFilename, csvTime } from "./csv.mjs";
import { parseRange, filterHistory } from "./chart-range.mjs";

/** "7-days", "30-days", "90-days" or "all", for the file name. */
export function rangeSlug(range) {
  const r = parseRange(range);
  return r === "all" ? "all" : `${r}-days`;
}

export const HISTORY_COLUMNS = [
  { key: "checkedAt", header: "checked_at_utc" },
  { key: "mapRank", header: "map_rank" },
  { key: "found", header: "found_in_top_20" },
  { key: "organicRank", header: "organic_rank" },
  { key: "query", header: "query" },
  { key: "country", header: "country" },
];

export const COMPETITOR_COLUMNS = [
  { key: "rank", header: "rank" },
  { key: "name", header: "name" },
  { key: "rating", header: "rating" },
  { key: "reviews", header: "reviews" },
  { key: "reviewsGained", header: "reviews_gained_this_week" },
  { key: "growthDays", header: "measured_over_days" },
];

/**
 * One CSV row per stored check, oldest first. map_rank is blank when the business wasn't in the top 20, and
 * organic_rank is blank when that check didn't run the regular-results search or the business wasn't in it.
 */
export function historyRows(snapshots) {
  return (snapshots ?? []).map((s) => ({
    checkedAt: csvTime(s.checkedAt),
    mapRank: s.found ? s.position : null,
    found: Boolean(s.found),
    organicRank: s.organicChecked && Number.isInteger(s.organicPosition) ? s.organicPosition : null,
    query: s.queryText,
    country: String(s.country ?? "").toUpperCase(),
  }));
}

/**
 * The checks in the range picked on the chart (7, 30 or 90 days back from the latest check, or all; 30 by default),
 * filtered exactly like the chart (lib/chart-range.mjs), with the range in the file name.
 * @returns {Promise<null | { filename: string, csv: string }>} null when there is no such business.
 */
export async function loadHistoryCsv(businessId, { sql = defaultSql, range } = {}) {
  const [business] = await sql`SELECT id, name FROM businesses WHERE id = ${businessId}`;
  if (!business) return null;
  const snapshots = await sql`
    SELECT
      s.checked_at AS "checkedAt",
      s.position,
      s.found,
      s.organic_position AS "organicPosition",
      (s.in_organic_map_pack IS NOT NULL) AS "organicChecked",
      q.query_text AS "queryText",
      q.country
    FROM snapshots s
    JOIN queries q ON q.id = s.query_id
    WHERE s.business_id = ${businessId}
    ORDER BY s.checked_at ASC
  `;
  const inRange = filterHistory(snapshots, range);
  return {
    filename: csvFilename(business.name, business.id, `rank-history-${rangeSlug(range)}`),
    csv: toCsv(HISTORY_COLUMNS, historyRows(inRange)),
  };
}

/** The competitor card's list (lib/competitors.mjs getCompetitorData) as CSV rows. */
export function competitorRows(data) {
  return (data?.competitors ?? []).map((c) => ({
    rank: c.position,
    name: c.title,
    rating: c.rating,
    reviews: c.reviews,
    reviewsGained: c.reviewsGained,
    growthDays: c.reviewsGained === null || c.reviewsGained === undefined ? null : c.growthDays,
  }));
}

export function competitorsCsv(data) {
  return { filename: csvFilename(data.business?.name, data.business?.id, "competitors"), csv: toCsv(COMPETITOR_COLUMNS, competitorRows(data)) };
}
