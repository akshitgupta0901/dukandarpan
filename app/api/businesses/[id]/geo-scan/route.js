import { NextResponse } from "next/server";
import { loadGeoScan } from "../../../../../lib/geo-scan-data.mjs";
import { runGeoScan, GeoScanError } from "../../../../../lib/geo-scan.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A scan runs up to 49 searches, a few at a time, so it needs more time than a normal request.
export const maxDuration = 60;

function parseId(id) {
  const businessId = Number(id);
  return Number.isInteger(businessId) ? businessId : null;
}

/**
 * GET /api/businesses/:id/geo-scan[?scan=<scanId>]
 * The latest stored geo-grid scan for the business (or null), or the one asked for with ?scan= (it must
 * belong to this business), plus the options for a new one and how long until a new one is allowed.
 * Reads stored data only: no search, no credits.
 */
export async function GET(request, { params }) {
  const businessId = parseId((await params).id);
  if (businessId === null) return NextResponse.json({ error: "invalid business id" }, { status: 400 });
  const scanParam = new URL(request.url).searchParams.get("scan");
  const scanId = scanParam === null ? null : /^\d{1,15}$/.test(scanParam) ? Number(scanParam) : NaN;
  if (Number.isNaN(scanId)) return NextResponse.json({ error: "invalid scan id" }, { status: 400 });

  try {
    const result = await loadGeoScan(businessId, { scanId });
    if (result.kind === "no_business") return NextResponse.json({ error: `No business with id ${businessId}` }, { status: 404 });
    if (result.kind === "no_scan") return NextResponse.json({ error: `No scan ${scanId} for this business` }, { status: 404 });
    if (result.kind === "untracked") {
      return NextResponse.json(
        { error: `${result.business.name} isn't tracked on any query, so there is nothing to scan.` },
        { status: 404 }
      );
    }
    return NextResponse.json(result.view, { status: 200 });
  } catch (err) {
    console.error(`[api/businesses/${businessId}/geo-scan GET] failed:`, err);
    return NextResponse.json({ error: "Couldn't load the local grid." }, { status: 500 });
  }
}

/**
 * POST /api/businesses/:id/geo-scan   body: { size?: 3|5|7, radiusM?: number, confirmCredits: number }
 * Runs a live scan: size x size map searches (9, 25 or 49 credits). `confirmCredits` must equal that
 * cost exactly. Once per business per 24 hours; refused for demo data. See lib/geo-scan.mjs.
 */
export async function POST(request, { params }) {
  const businessId = parseId((await params).id);
  if (businessId === null) return NextResponse.json({ error: "invalid business id" }, { status: 400 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  try {
    const result = await runGeoScan(businessId, {
      size: body?.size,
      radiusM: body?.radiusM,
      confirmCredits: body?.confirmCredits,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof GeoScanError) {
      const headers = err.extra.retryAfterSeconds ? { "Retry-After": String(err.extra.retryAfterSeconds) } : undefined;
      return NextResponse.json({ error: err.message, ...err.extra }, { status: err.status, headers });
    }
    console.error(`[api/businesses/${businessId}/geo-scan POST] failed:`, err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
