/**
 * Demo mode: generated sample data, kept clearly apart from real data.
 *
 * Demo queries are flagged queries.is_demo (migration 0006). They exist so a
 * visitor sees a populated dashboard with no setup (see db/seed-demo.mjs and
 * lib/demo-data.mjs). Everything that could spend search credits or present
 * data as live goes through the helpers here so demo queries are never
 * searched, and the UI can label them.
 */
export const DEMO_CATEGORY = "demo cafe";
export const DEMO_QUERY_TEXT = "cafe near Katpadi (demo)";
export const DEMO_LIVE_CHECK_MESSAGE = "This is sample data, so live checks are turned off.";

export const ARCHIVED_CHECK_MESSAGE = "Tracking is stopped for this search, so it isn't checked.";

/** Queries a live search is allowed to run for: everything except demo queries. */
export function excludeDemoQueries(queries) {
  return queries.filter((q) => !q.is_demo);
}

/**
 * Queries the daily check searches: not demo, and not archived ("Stop tracking"), so a stopped search never
 * spends credits. Rows carry archived_at from the queries table.
 */
export function searchableQueries(queries) {
  return excludeDemoQueries(queries).filter((q) => !q.archived_at);
}

/** Backstop for any code path that is about to run a live search for a query row: never demo, never archived. */
export function assertLiveQuery(query) {
  if (query?.is_demo) throw new Error(DEMO_LIVE_CHECK_MESSAGE);
  if (query?.archived_at) throw new Error(ARCHIVED_CHECK_MESSAGE);
  return query;
}
