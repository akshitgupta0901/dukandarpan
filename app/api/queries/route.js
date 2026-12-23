import { NextResponse } from "next/server";
import { sql } from "../../../lib/db.mjs";
import { geocodeLocation, isLatLng } from "../../../lib/geocode.mjs";
import { normalizeLocale } from "../../../lib/locales.mjs";
import { generateOwnerKey, hashOwnerKey } from "../../../lib/owner-key.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export async function GET() {
  try {
    const rows = await sql`
      SELECT id, query_text AS "queryText", category, lat, lng, location_text AS "locationText", country, language, is_demo AS "isDemo"
      FROM queries
      WHERE archived_at IS NULL
      ORDER BY category, query_text
    `;
    return NextResponse.json({ queries: rows }, { status: 200 });
  } catch (err) {
    console.error("[api/queries GET] failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}


export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const queryText = String(body?.queryText ?? "").trim();
  const category = String(body?.category ?? "").trim();
  const location = String(body?.location ?? "").trim();
  const businessNames = Array.isArray(body?.businessNames)
    ? [...new Set(body.businessNames.map((n) => String(n ?? "").trim()).filter(Boolean))]
    : [];

  if (!queryText) return NextResponse.json({ error: "queryText is required" }, { status: 400 });
  if (!category) return NextResponse.json({ error: "category is required" }, { status: 400 });
  if (!location) return NextResponse.json({ error: "location is required" }, { status: 400 });

  let locale;
  try {
    locale = normalizeLocale({ country: body?.country, language: body?.language });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  let lat, lng;
  try {
    ({ lat, lng } = await geocodeLocation(location));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  // The place name the user typed is what the regular-results search needs as its `location`.
  // Bare coordinates can't be used that way, so those queries stay maps-only (NULL).
  const locationText = isLatLng(location) ? null : location;

  // A new search gets an owner key: only its hash is stored, and the key goes back to this browser once, so
  // whoever added the search can edit or stop it later (lib/query-manage.mjs). The key is never logged.
  const ownerKey = generateOwnerKey();

  try {
    let [query] = await sql`
      INSERT INTO queries (query_text, category, lat, lng, location_text, country, language, owner_key_hash)
      VALUES (${queryText}, ${category}, ${lat}, ${lng}, ${locationText}, ${locale.country}, ${locale.language}, ${hashOwnerKey(ownerKey)})
      ON CONFLICT (query_text) DO NOTHING
      RETURNING id, query_text AS "queryText", category, lat, lng, location_text AS "locationText", country, language
    `;
    const created = Boolean(query);
    if (!created) {
      // The search already exists. It belongs to whoever added it: its place, country and language stay as they
      // are and no key is handed out. Businesses typed here are still added to it. A stopped search stays stopped.
      [query] = await sql`
        SELECT id, query_text AS "queryText", category, lat, lng, location_text AS "locationText", country, language,
               is_demo AS "isDemo", archived_at AS "archivedAt"
        FROM queries WHERE query_text = ${queryText}
      `;
      if (query.isDemo) return NextResponse.json({ error: "That is the demo search. Pick different search text." }, { status: 409 });
      if (query.archivedAt) {
        // "stopped" lets a browser that holds this search's key offer Resume (it asks /api/queries/stopped, which
        // checks the key). Nothing about the search is returned here.
        return NextResponse.json(
          { error: "A search with this text exists, but tracking for it was stopped. Whoever added it can resume it.", code: "stopped" },
          { status: 409 }
        );
      }
      if (query.category !== category) {
        return NextResponse.json({ error: `A search with this text already exists under "${query.category}".` }, { status: 409 });
      }
      delete query.isDemo;
      delete query.archivedAt;
    }

    const businessesAdded = [];
    for (const name of businessNames) {
      const [business] = await sql`
        INSERT INTO businesses (name, category)
        VALUES (${name}, ${category})
        ON CONFLICT (name, category) DO UPDATE SET category = EXCLUDED.category
        RETURNING id, name, category
      `;
      await sql`
        INSERT INTO tracking (business_id, query_id)
        VALUES (${business.id}, ${query.id})
        ON CONFLICT (business_id, query_id) DO NOTHING
      `;
      businessesAdded.push(business);
    }

    return NextResponse.json({ query, businessesAdded, created, ownerKey: created ? ownerKey : null }, { status: 200 });
  } catch (err) {
    console.error("[api/queries POST] failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
