import { NextResponse } from "next/server";
import { loadHistoryCsv } from "../../../../../lib/csv-export.mjs";
import { contentDisposition } from "../../../../../lib/csv.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/businesses/:id/history.csv[?range=7|30|90|all]
 * The business's rank history in the range picked on the chart (30 days when absent) as a CSV download (date,
 * map rank, found, organic rank, query, country). Reads stored data only: no search, no credits.
 */
export async function GET(request, { params }) {
  const { id } = await params;
  const businessId = Number(id);
  if (!Number.isInteger(businessId) || businessId <= 0) {
    return NextResponse.json({ error: "invalid business id" }, { status: 400 });
  }
  try {
    const out = await loadHistoryCsv(businessId, { range: new URL(request.url).searchParams.get("range") });
    if (!out) return NextResponse.json({ error: `No business with id ${businessId}` }, { status: 404 });
    return new Response(out.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(out.filename),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error(`[api/businesses/${businessId}/history.csv] failed:`, err);
    return NextResponse.json({ error: "Couldn't build the CSV." }, { status: 500 });
  }
}
