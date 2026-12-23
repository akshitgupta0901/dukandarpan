import { NextResponse } from "next/server";
import { parseAlertsParams } from "../../../lib/alerts-feed.mjs";
import { loadAlertsPage, countAlerts } from "../../../lib/alerts-data.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/alerts[?limit=20][&businessId=14][&category=cafe][&before=<cursor>][&since=<ISO>]
 *   -> { alerts, hasMore, nextCursor }, newest first. `before` is the previous page's nextCursor.
 * GET /api/alerts?count=1[&businessId=..][&category=..][&since=..]
 *   -> { count }, counted on the server (the Overview's "Alerts, 7 days" tile).
 * Reads stored data only: no search, no credits. See lib/alerts-feed.mjs and lib/alerts-data.mjs.
 */
export async function GET(request) {
  const params = parseAlertsParams(new URL(request.url).searchParams);
  if (!params.ok) return NextResponse.json({ error: params.error }, { status: 400 });

  try {
    if (params.countOnly) {
      const count = await countAlerts(params);
      return NextResponse.json({ count }, { status: 200 });
    }
    const page = await loadAlertsPage(params);
    return NextResponse.json(page, { status: 200 });
  } catch (err) {
    console.error("[api/alerts] failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
