import { NextResponse } from "next/server";
import { editQuery, setArchived, ManageError } from "../../../../lib/query-manage.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/queries/:id   header X-Owner-Key: <key>
 *   body { archived: true | false }                       stop tracking, or undo it
 *   body { businessId, businessName, queryText, location, country, language }   edit the search
 * Only the browser holding the search's owner key may do this (checked in lib/query-manage.mjs with a
 * constant-time compare). The key travels in a header, never in the URL, and is never logged.
 */
export async function PATCH(request, { params }) {
  const { id } = await params;
  const queryId = /^\d{1,10}$/.test(String(id)) ? Number(id) : null;
  if (!queryId) return NextResponse.json({ error: "invalid search id" }, { status: 400 });
  const key = request.headers.get("x-owner-key") ?? "";

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  try {
    const result = "archived" in (body ?? {}) ? await setArchived(queryId, key, body.archived) : await editQuery(queryId, key, body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof ManageError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error(`[api/queries/${queryId} PATCH] failed:`, err.message);
    return NextResponse.json({ error: "Couldn't save the change." }, { status: 500 });
  }
}
