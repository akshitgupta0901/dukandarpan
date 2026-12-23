import { NextResponse } from "next/server";
import { listGeoScans } from "../../../../../lib/geo-scan-data.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/businesses/:id/geo-scans
 * Every stored geo-grid scan for the business, newest first: id, date, grid size, area, the share of points
 * where it is in the top 3, and its average rank where found. Reads stored data only: no search, no credits.
 */
export async function GET(_request, { params }) {
  const { id } = await params;
  const businessId = /^\d{1,15}$/.test(String(id)) ? Number(id) : null;
  if (!businessId) {
    return NextResponse.json({ error: "invalid business id" }, { status: 400 });
  }
  try {
    const scans = await listGeoScans(businessId);
    if (scans === null) return NextResponse.json({ error: `No business with id ${businessId}` }, { status: 404 });
    return NextResponse.json({ scans }, { status: 200 });
  } catch (err) {
    console.error(`[api/businesses/${businessId}/geo-scans] failed:`, err);
    return NextResponse.json({ error: "Couldn't load the scan history." }, { status: 500 });
  }
}
