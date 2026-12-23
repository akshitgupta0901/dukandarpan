import { NextResponse } from "next/server";
import { getCompetitorData } from "../../../../../lib/competitors.mjs";
import { competitorsCsv } from "../../../../../lib/csv-export.mjs";
import { contentDisposition } from "../../../../../lib/csv.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/businesses/:id/competitors.csv
 * The competitor card's list as a CSV download (rank, name, rating, reviews, reviews gained this week).
 * Same data as /api/businesses/:id/competitors, read from the stored search response: no search, no credits.
 */
export async function GET(_request, { params }) {
  const { id } = await params;
  const businessId = Number(id);
  if (!Number.isInteger(businessId) || businessId <= 0) {
    return NextResponse.json({ error: "invalid business id" }, { status: 400 });
  }
  try {
    const data = await getCompetitorData(businessId);
    if (!data) return NextResponse.json({ error: `No business with id ${businessId}` }, { status: 404 });
    const out = competitorsCsv(data);
    return new Response(out.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(out.filename),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error(`[api/businesses/${businessId}/competitors.csv] failed:`, err);
    return NextResponse.json({ error: "Couldn't build the CSV." }, { status: 500 });
  }
}
