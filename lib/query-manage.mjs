/**
 * Editing and archiving a search ("Edit" / "Stop tracking"), guarded by its owner key (lib/owner-key.mjs).
 * There is no login: the browser that added a search holds its key, and every change is checked here, on the
 * server. Demo searches can't be changed. Archiving only sets archived_at, so it can be undone; nothing is
 * deleted. `sql` and `geocode` are injectable for tests.
 */
import { sql as defaultSql } from "./db.mjs";
import { geocodeLocation as defaultGeocode, isLatLng } from "./geocode.mjs";
import { normalizeLocale } from "./locales.mjs";
import { verifyOwnerKey } from "./owner-key.mjs";

export class ManageError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ManageError";
    this.status = status;
  }
}

const FIELD_MAX = 200;

/**
 * The edit form's fields, trimmed and checked. Business name, search text and place are required; country
 * and language must be ones the app supports.
 * @returns {{ ok: true, value: { businessId: number, businessName: string, queryText: string, location: string, country: string, language: string } } | { ok: false, error: string }}
 */
export function validateEditInput(body) {
  const text = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const businessId = Number(body?.businessId);
  const businessName = text(body?.businessName);
  const queryText = text(body?.queryText);
  const location = text(body?.location);
  if (!Number.isInteger(businessId) || businessId <= 0) return { ok: false, error: "businessId is required" };
  if (!businessName) return { ok: false, error: "The business name can't be empty." };
  if (!queryText) return { ok: false, error: "The search text can't be empty." };
  if (!location) return { ok: false, error: "The place can't be empty." };
  if ([businessName, queryText, location].some((v) => v.length > FIELD_MAX)) return { ok: false, error: `Keep each field under ${FIELD_MAX} characters.` };
  let locale;
  try {
    locale = normalizeLocale({ country: body?.country, language: body?.language });
  } catch (err) {
    return { ok: false, error: err.message };
  }
  return { ok: true, value: { businessId, businessName, queryText, location, country: locale.country, language: locale.language } };
}

/** The place as it was typed when the search was added: the place name, or "lat,lng" for a search added by coordinates. */
export function currentPlace(row) {
  return row.locationText ?? `${row.lat},${row.lng}`;
}

/** Whether the place changed, so the search has to be geocoded again (ignoring case and spacing). */
export function placeChanged(row, location) {
  const norm = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return norm(currentPlace(row)) !== norm(location);
}

/** May `key` change this search? Throws ManageError (404, 409 for demo, 403 for a missing or wrong key). */
export function authorize(row, key) {
  if (!row) throw new ManageError(404, "No such search.");
  if (row.isDemo) throw new ManageError(409, "Demo searches can't be edited or stopped.");
  if (!row.ownerKeyHash || !verifyOwnerKey(key, row.ownerKeyHash)) {
    throw new ManageError(403, "This browser can't manage this search.");
  }
  return row;
}

export async function loadManageTarget(queryId, { sql = defaultSql } = {}) {
  const [row] = await sql`
    SELECT
      id,
      query_text AS "queryText",
      category,
      lat,
      lng,
      location_text AS "locationText",
      country,
      language,
      is_demo AS "isDemo",
      archived_at AS "archivedAt",
      owner_key_hash AS "ownerKeyHash"
    FROM queries
    WHERE id = ${queryId}
  `;
  return row ?? null;
}

const isUniqueViolation = (err) => err?.code === "23505" || /duplicate key/i.test(err?.message ?? "");

/**
 * Edit a search: its text, place (geocoded again only when it changed), country and language, and the name of
 * the business being edited (which must be tracked on this search).
 * @returns {Promise<{ queryId: number, queryText: string, regeocoded: boolean, businessId: number, businessName: string }>}
 */
export async function editQuery(queryId, key, body, { sql = defaultSql, geocode = defaultGeocode } = {}) {
  const row = authorize(await loadManageTarget(queryId, { sql }), key);
  if (row.archivedAt) throw new ManageError(409, "Tracking is stopped for this search. Undo that first.");
  const input = validateEditInput(body);
  if (!input.ok) throw new ManageError(400, input.error);
  const v = input.value;

  const [business] = await sql`
    SELECT b.id, b.name FROM businesses b
    JOIN tracking t ON t.business_id = b.id
    WHERE b.id = ${v.businessId} AND t.query_id = ${queryId}
  `;
  if (!business) throw new ManageError(400, "That business isn't tracked on this search.");

  let { lat, lng, locationText } = row;
  const regeocoded = placeChanged(row, v.location);
  if (regeocoded) {
    try {
      ({ lat, lng } = await geocode(v.location));
    } catch (err) {
      throw new ManageError(400, err.message);
    }
    locationText = isLatLng(v.location) ? null : v.location;
  }

  try {
    await sql`
      UPDATE queries
      SET query_text = ${v.queryText}, lat = ${lat}, lng = ${lng}, location_text = ${locationText},
          country = ${v.country}, language = ${v.language}
      WHERE id = ${queryId}
    `;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ManageError(409, "Another search already uses that search text.");
    throw err;
  }
  if (business.name !== v.businessName) {
    try {
      await sql`UPDATE businesses SET name = ${v.businessName} WHERE id = ${v.businessId}`;
    } catch (err) {
      if (isUniqueViolation(err)) throw new ManageError(409, "Another business in this category already has that name.");
      throw err;
    }
  }
  return { queryId, queryText: v.queryText, regeocoded, businessId: v.businessId, businessName: v.businessName };
}

/** Stop tracking (archived: true) or undo it (archived: false). Nothing is deleted. */
export async function setArchived(queryId, key, archived, { sql = defaultSql } = {}) {
  const row = authorize(await loadManageTarget(queryId, { sql }), key);
  if (typeof archived !== "boolean") throw new ManageError(400, "archived must be true or false");
  if (archived) await sql`UPDATE queries SET archived_at = COALESCE(archived_at, now()) WHERE id = ${queryId}`;
  else await sql`UPDATE queries SET archived_at = NULL WHERE id = ${queryId}`;
  return { queryId, queryText: row.queryText, archived };
}

export const MAX_KEYS_PER_REQUEST = 50;

/**
 * The stopped searches this browser may see: `keys` is { queryId: key } from its localStorage. A stopped search is
 * returned only when the key for it verifies against the stored hash, so nobody learns about anyone else's.
 * @returns {Promise<Array<{ id: number, queryText: string, category: string, archivedAt: string }>>}
 */
export async function loadStoppedForKeys(keys, { sql = defaultSql } = {}) {
  const entries = Object.entries(keys && typeof keys === "object" && !Array.isArray(keys) ? keys : {})
    .filter(([id, key]) => /^\d{1,10}$/.test(id) && Number(id) > 0 && typeof key === "string")
    .slice(0, MAX_KEYS_PER_REQUEST);
  if (entries.length === 0) return [];
  const ids = entries.map(([id]) => Number(id));
  const rows = await sql`
    SELECT id, query_text AS "queryText", category, archived_at AS "archivedAt", owner_key_hash AS "ownerKeyHash"
    FROM queries
    WHERE id = ANY(${ids}::int[]) AND archived_at IS NOT NULL AND is_demo = false
    ORDER BY archived_at DESC, id DESC
  `;
  const keyFor = new Map(entries.map(([id, key]) => [Number(id), key]));
  return rows
    .filter((r) => r.ownerKeyHash && verifyOwnerKey(keyFor.get(r.id), r.ownerKeyHash))
    .map((r) => ({ id: r.id, queryText: r.queryText, category: r.category, archivedAt: new Date(r.archivedAt).toISOString() }));
}

