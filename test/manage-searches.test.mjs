import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateOwnerKey, hashOwnerKey, verifyOwnerKey, isOwnerKeyShape } from "../lib/owner-key.mjs";
import { parseOwnerKeys, withOwnerKey, ownerKeyFor, parseClaim, withoutClaim } from "../lib/owner-keys-store.mjs";
import { validateEditInput, placeChanged, authorize, editQuery, setArchived, loadStoppedForKeys, ManageError } from "../lib/query-manage.mjs";
import { claimQuery, manageLink, parseClaimArgs, ClaimError } from "../lib/claim-query.mjs";
import { searchableQueries, assertLiveQuery, ARCHIVED_CHECK_MESSAGE } from "../lib/demo.mjs";
import { runQueriesSequentially } from "../lib/run-all-checks.mjs";
import { checkBusinessNow } from "../lib/check-business.mjs";
import { runGeoScan } from "../lib/geo-scan.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const KEY = generateOwnerKey();
const OTHER = generateOwnerKey();

/** A tagged-template double: the first rule whose pattern matches the SQL text answers; every call is recorded. */
function fakeSql(rules) {
  const seen = [];
  const sql = async (strings, ...values) => {
    const text = strings.join("?");
    seen.push({ text, values });
    for (const [pattern, rows] of rules) if (pattern.test(text)) return typeof rows === "function" ? rows(values) : rows;
    return [];
  };
  sql.seen = seen;
  return sql;
}

const SEARCH = { id: 4, queryText: "cafe near VIT Vellore", category: "cafe", lat: 12.97, lng: 79.16, locationText: "VIT Vellore", country: "in", language: "en", isDemo: false, archivedAt: null, ownerKeyHash: hashOwnerKey(KEY) };

describe("owner keys", () => {
  test("random, URL-safe, and only the hash is ever stored", () => {
    assert.ok(isOwnerKeyShape(KEY));
    assert.notEqual(KEY, OTHER);
    assert.match(hashOwnerKey(KEY), /^[0-9a-f]{64}$/);
    assert.ok(!hashOwnerKey(KEY).includes(KEY));
  });

  test("verify: the right key only, and nothing malformed", () => {
    assert.equal(verifyOwnerKey(KEY, hashOwnerKey(KEY)), true);
    assert.equal(verifyOwnerKey(OTHER, hashOwnerKey(KEY)), false);
    for (const bad of ["", null, undefined, "short", `${KEY}x`, hashOwnerKey(KEY)]) assert.equal(verifyOwnerKey(bad, hashOwnerKey(KEY)), false);
    assert.equal(verifyOwnerKey(KEY, null), false);
    assert.equal(verifyOwnerKey(KEY, "not-a-hash"), false);
  });

  test("the compare is constant-time (timingSafeEqual on fixed-length digests)", () => {
    const source = fs.readFileSync(path.join(ROOT, "lib", "owner-key.mjs"), "utf8");
    assert.match(source, /timingSafeEqual\(given, stored\)/);
    assert.doesNotMatch(source, /console\./, "keys are never logged");
  });
});

describe("the browser's key store", () => {
  test("parse, add and look up, dropping anything malformed", () => {
    assert.deepEqual(parseOwnerKeys("not json"), {});
    assert.deepEqual(parseOwnerKeys(JSON.stringify({ 4: KEY, x: KEY, 5: "short", 6: 7 })), { 4: KEY });
    const keys = withOwnerKey({}, 9, OTHER);
    assert.equal(ownerKeyFor(keys, 9), OTHER);
    assert.equal(ownerKeyFor(keys, 4), null);
    assert.deepEqual(withOwnerKey(keys, 0, KEY), keys);
    assert.deepEqual(withOwnerKey(keys, 3, "bad"), keys);
  });

  test("a manage link in the fragment (and ?claim= too), removed from the address afterwards", () => {
    assert.deepEqual(parseClaim("", `#claim=${KEY}&query=12`), { key: KEY, queryId: 12 });
    assert.deepEqual(parseClaim(`?claim=${KEY}&query=12`, ""), { key: KEY, queryId: 12 });
    assert.equal(parseClaim("", "#claim=short&query=12"), null);
    assert.equal(parseClaim("", `#claim=${KEY}`), null);
    assert.deepEqual(withoutClaim("?category=cafe", `#claim=${KEY}&query=12`), { search: "?category=cafe", hash: "" });
    assert.deepEqual(withoutClaim(`?claim=${KEY}&query=12&category=cafe`, ""), { search: "?category=cafe", hash: "" });
    // the homepage form also uses "query": it is left alone when there is no claim
    assert.deepEqual(withoutClaim("?business=A&query=cafe+in+Pune", ""), { search: "?business=A&query=cafe+in+Pune", hash: "" });
  });
});

describe("edit and stop tracking", () => {
  const body = { businessId: 10, businessName: "Café Laylat", queryText: "cafe near VIT Vellore", location: "VIT Vellore", country: "in", language: "en" };

  test("validation", () => {
    assert.equal(validateEditInput(body).ok, true);
    assert.equal(validateEditInput({ ...body, businessName: "  " }).error, "The business name can't be empty.");
    assert.equal(validateEditInput({ ...body, queryText: "" }).ok, false);
    assert.equal(validateEditInput({ ...body, location: "" }).ok, false);
    assert.equal(validateEditInput({ ...body, country: "zz" }).ok, false);
    assert.equal(validateEditInput({ ...body, businessId: "x" }).ok, false);
  });

  test("the place is only looked up again when it changed", () => {
    assert.equal(placeChanged(SEARCH, " vit  vellore "), false);
    assert.equal(placeChanged(SEARCH, "Katpadi"), true);
    assert.equal(placeChanged({ ...SEARCH, locationText: null }, "12.97,79.16"), false);
  });

  test("who may change it: 404, demo 409, missing or wrong key 403", () => {
    assert.throws(() => authorize(null, KEY), { status: 404 });
    assert.throws(() => authorize({ ...SEARCH, isDemo: true }, KEY), { status: 409, message: /Demo searches/ });
    assert.throws(() => authorize(SEARCH, ""), { status: 403 });
    assert.throws(() => authorize(SEARCH, OTHER), { status: 403 });
    assert.throws(() => authorize({ ...SEARCH, ownerKeyHash: null }, KEY), { status: 403 });
    assert.equal(authorize(SEARCH, KEY), SEARCH);
  });

  test("without the key nothing is written", async () => {
    const sql = fakeSql([[/FROM queries\s+WHERE id/, [SEARCH]]]);
    await assert.rejects(setArchived(4, OTHER, true, { sql }), { status: 403 });
    await assert.rejects(editQuery(4, "", body, { sql }), { status: 403 });
    assert.ok(sql.seen.every((q) => /^\s*SELECT/.test(q.text)), "only reads");
  });

  test("stop tracking sets archived_at, undo clears it; nothing is deleted", async () => {
    const sql = fakeSql([[/FROM queries\s+WHERE id/, [SEARCH]]]);
    assert.deepEqual(await setArchived(4, KEY, true, { sql }), { queryId: 4, queryText: SEARCH.queryText, archived: true });
    await setArchived(4, KEY, false, { sql });
    const writes = sql.seen.filter((q) => !/^\s*SELECT/.test(q.text)).map((q) => q.text);
    assert.match(writes[0], /SET archived_at = COALESCE\(archived_at, now\(\)\)/);
    assert.match(writes[1], /SET archived_at = NULL/);
    assert.ok(sql.seen.every((q) => !/DELETE/i.test(q.text)));
    await assert.rejects(setArchived(4, KEY, "yes", { sql }), { status: 400 });
  });

  test("demo searches can't be stopped, even with a key", async () => {
    const sql = fakeSql([[/FROM queries\s+WHERE id/, [{ ...SEARCH, isDemo: true }]]]);
    await assert.rejects(setArchived(4, KEY, true, { sql }), { status: 409 });
  });

  test("edit: same place keeps the map position, a new place is geocoded once", async () => {
    let geocoded = 0;
    const geocode = async () => {
      geocoded++;
      return { lat: 12.95, lng: 79.13 };
    };
    const rules = [
      [/FROM queries\s+WHERE id/, [SEARCH]],
      [/FROM businesses b\s+JOIN tracking/, [{ id: 10, name: "Cafe Laylat" }]],
    ];
    let sql = fakeSql(rules);
    const same = await editQuery(4, KEY, body, { sql, geocode });
    assert.equal(same.regeocoded, false);
    assert.equal(geocoded, 0);
    assert.ok(sql.seen.some((q) => /UPDATE businesses SET name/.test(q.text)), "the business was renamed");

    sql = fakeSql(rules);
    const moved = await editQuery(4, KEY, { ...body, location: "Katpadi" }, { sql, geocode });
    assert.equal(moved.regeocoded, true);
    assert.equal(geocoded, 1);
    const update = sql.seen.find((q) => /UPDATE queries/.test(q.text));
    assert.deepEqual(update.values.slice(0, 4), ["cafe near VIT Vellore", 12.95, 79.13, "Katpadi"]);
  });

  test("edit refuses a business from another search, an archived search, and taken names", async () => {
    await assert.rejects(editQuery(4, KEY, body, { sql: fakeSql([[/FROM queries\s+WHERE id/, [SEARCH]]]) }), { status: 400, message: /isn't tracked on this search/ });
    await assert.rejects(editQuery(4, KEY, body, { sql: fakeSql([[/FROM queries\s+WHERE id/, [{ ...SEARCH, archivedAt: "2026-12-23" }]]]) }), { status: 409 });
    const taken = fakeSql([
      [/FROM queries\s+WHERE id/, [SEARCH]],
      [/FROM businesses b\s+JOIN tracking/, [{ id: 10, name: "Cafe Laylat" }]],
      [/UPDATE queries/, () => Promise.reject(Object.assign(new Error("duplicate key"), { code: "23505" }))],
    ]);
    await assert.rejects(editQuery(4, KEY, { ...body, queryText: "taken" }, { sql: taken }), (err) => err instanceof ManageError && err.status === 409);
  });
});

describe("npm run query:claim", () => {
  test("sets a new key (hash only) and returns a one-time link with the key in the fragment", async () => {
    const sql = fakeSql([[/FROM queries WHERE id/, [{ id: 4, queryText: "cafe near VIT Vellore", isDemo: false, hadKey: false }]]]);
    const out = await claimQuery("4", { sql, generate: () => KEY, baseUrl: "https://example.test/" });
    assert.equal(out.link, `https://example.test/dashboard#claim=${KEY}&query=4`);
    const update = sql.seen.find((q) => /UPDATE queries SET owner_key_hash/.test(q.text));
    assert.deepEqual(update.values, [hashOwnerKey(KEY), 4]);
    assert.ok(!sql.seen.some((q) => q.values.includes(KEY)), "the key itself never reaches the database");
    assert.deepEqual(parseClaim("", new URL(out.link).hash), { key: KEY, queryId: 4 });
  });

  test("refuses bad ids, unknown searches and demo searches", async () => {
    await assert.rejects(claimQuery("abc", { sql: fakeSql([]) }), ClaimError);
    await assert.rejects(claimQuery("9", { sql: fakeSql([]) }), /No search with id 9/);
    await assert.rejects(claimQuery("7", { sql: fakeSql([[/FROM queries/, [{ id: 7, isDemo: true }]]]) }), /Demo searches/);
  });

  test("arguments: the id with or without --base, in either order", () => {
    assert.deepEqual(parseClaimArgs(["4"]), { ok: true, queryId: "4", baseUrl: null });
    assert.deepEqual(parseClaimArgs(["4", "--base", "https://example.test"]), { ok: true, queryId: "4", baseUrl: "https://example.test" });
    assert.deepEqual(parseClaimArgs(["--base", "https://example.test", "4"]), { ok: true, queryId: "4", baseUrl: "https://example.test" });
  });

  test("arguments: no id, --base without a value, extras", () => {
    assert.match(parseClaimArgs([]).error, /Pass a search id/);
    assert.match(parseClaimArgs(["--base", "https://example.test"]).error, /Pass a search id/);
    assert.match(parseClaimArgs(["4", "--base"]).error, /--base needs a URL/);
    assert.match(parseClaimArgs(["--base", "--other", "4"]).error, /--base needs a URL/);
    assert.match(parseClaimArgs(["4", "5"]).error, /one search id/);
    assert.match(parseClaimArgs(["4", "--force"]).error, /Unknown option/);
  });

  test("manageLink", () => {
    assert.equal(manageLink("http://localhost:3001", 3, KEY), `http://localhost:3001/dashboard#claim=${KEY}&query=3`);
  });
});

describe("stopped searches this browser can resume", () => {
  const rows = [
    { id: 4, queryText: "cafe near VIT Vellore", category: "cafe", archivedAt: "2026-12-23T10:00:00Z", ownerKeyHash: hashOwnerKey(KEY) },
    { id: 5, queryText: "gym near VIT Vellore", category: "gym", archivedAt: "2026-12-22T10:00:00Z", ownerKeyHash: hashOwnerKey(OTHER) },
    { id: 6, queryText: "salon in Katpadi", category: "salon", archivedAt: "2026-12-21T10:00:00Z", ownerKeyHash: null },
  ];

  test("only searches whose key checks out are returned, without the hash", async () => {
    const sql = fakeSql([[/FROM queries/, rows]]);
    const out = await loadStoppedForKeys({ 4: KEY, 5: KEY, 6: KEY }, { sql });
    assert.deepEqual(out, [{ id: 4, queryText: "cafe near VIT Vellore", category: "cafe", archivedAt: "2026-12-23T10:00:00.000Z" }]);
    assert.match(sql.seen[0].text, /archived_at IS NOT NULL AND is_demo = false/);
    assert.deepEqual(sql.seen[0].values, [[4, 5, 6]]);
  });

  test("no keys, or malformed ones, never reach the database", async () => {
    const sql = fakeSql([[/FROM queries/, rows]]);
    assert.deepEqual(await loadStoppedForKeys({}, { sql }), []);
    assert.deepEqual(await loadStoppedForKeys(null, { sql }), []);
    assert.deepEqual(await loadStoppedForKeys({ abc: KEY, 0: KEY }, { sql }), []);
    assert.equal(sql.seen.length, 0);
  });
});

describe("archived searches are never searched", () => {
  const rows = [
    { id: 1, query_text: "gym near VIT Vellore", category: "gym", is_demo: false, archived_at: null },
    { id: 2, query_text: "cafe near Katpadi (demo)", category: "demo cafe", is_demo: true, archived_at: null },
    { id: 3, query_text: "salon in Katpadi", category: "salon", is_demo: false, archived_at: "2026-12-23T10:00:00Z" },
  ];

  test("the daily cron skips them", async () => {
    assert.deepEqual(searchableQueries(rows).map((r) => r.id), [1]);
    const checked = [];
    await runQueriesSequentially(rows, {
      runCheckFn: async (id) => {
        checked.push(id);
        return { rawResultId: 1, snapshots: [] };
      },
      alertsFn: async () => [],
      sleepFn: async () => {},
    });
    assert.deepEqual(checked, [1]);
  });

  test("the run-check backstop refuses them (run-now, the CLI and the button all pass through it)", () => {
    assert.throws(() => assertLiveQuery(rows[2]), { message: ARCHIVED_CHECK_MESSAGE });
    assert.equal(assertLiveQuery(rows[0]), rows[0]);
  });

  test("Run check now and a geo scan refuse them before any search", async () => {
    let searched = false;
    await assert.rejects(
      checkBusinessNow(10, {
        findTargetFn: async () => ({ id: 10, name: "Shop", queryId: 3, isDemo: false, isArchived: true, lastCheckedAt: null }),
        runCheckFn: async () => {
          searched = true;
        },
      }),
      { status: 409, message: ARCHIVED_CHECK_MESSAGE }
    );
    await assert.rejects(
      runGeoScan(10, { size: 3, radiusM: 1000, confirmCredits: 9 }, {
        findTargetFn: async () => ({ id: 10, name: "Shop", queryId: 3, lat: 1, lng: 2, isDemo: false, isArchived: true, lastScanAt: null }),
        searchFn: async () => {
          searched = true;
        },
      }),
      { status: 409 }
    );
    assert.equal(searched, false);
  });

  test("every list, alert page and the overview count leave them out", () => {
    const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
    assert.match(read("app", "api", "categories", "route.js"), /WHERE archived_at IS NULL/);
    assert.match(read("app", "api", "businesses", "route.js"), /AND q\.archived_at IS NULL/);
    assert.match(read("app", "api", "queries", "route.js"), /WHERE archived_at IS NULL/);
    const alerts = read("lib", "alerts-data.mjs");
    // loadAlertsPage (every filter and page) and countAlerts (the overview tile)
    assert.equal(alerts.match(/WHERE q\.archived_at IS NULL/g)?.length, 2);
    assert.match(read("lib", "run-all-checks.mjs"), /SELECT id, query_text, category, is_demo, archived_at FROM queries/);
    assert.match(read("lib", "run-check.mjs"), /is_demo, archived_at/);
  });
});
