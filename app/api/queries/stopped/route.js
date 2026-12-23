import { NextResponse } from "next/server";
import { loadStoppedForKeys, MAX_KEYS_PER_REQUEST } from "../../../../lib/query-manage.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/queries/stopped   body { keys: { "<queryId>": "<owner key>", ... } }
 * The stopped searches whose owner key this browser holds, so it can resume them. A search is only returned when
 * its key checks out on the server. The keys travel in the body (never a URL) and are never logged.
 * POST, not GET, because the request carries keys.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }
  const keys = body?.keys;
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) return NextResponse.json({ error: "keys must be an object" }, { status: 400 });
  if (Object.keys(keys).length > MAX_KEYS_PER_REQUEST) return NextResponse.json({ error: "too many keys" }, { status: 400 });
  try {
    const stopped = await loadStoppedForKeys(keys);
    return NextResponse.json({ stopped }, { status: 200 });
  } catch (err) {
    console.error("[api/queries/stopped] failed:", err.message);
    return NextResponse.json({ error: "Couldn't load stopped searches." }, { status: 500 });
  }
}
