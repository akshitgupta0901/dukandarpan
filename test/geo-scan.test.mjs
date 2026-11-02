import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  runGeoScan,
  GeoScanError,
  GEO_SCAN_COOLDOWN_MS,
  DEMO_SCAN_MESSAGE,
  scanCooldownRemainingMs,
  formatScanWait,
  compactListings,
} from "../lib/geo-scan.mjs";

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-11-03T10:00:00Z");

const TARGET = { id: 7, name: "Brew & Bloom Cafe", queryId: 3, queryText: "cafe near me", lat: 12.968, lng: 79.1503, isDemo: false, lastScanAt: null };

const listing = (position, title, extra = {}) => ({ position, title, rating: 4.2, reviews: 100 + position, ...extra });
const response = (...titles) => ({ local_results: titles.map((t, i) => listing(i + 1, t)) });

/** Build the dependencies for a scan; every one can be overridden per test. */
function deps(overrides = {}) {
  const calls = [];
  const saved = [];
  return {
    calls,
    saved,
    findTargetFn: async () => TARGET,
    searchFn: async (point, ctx) => {
      calls.push({ point, ctx });
      return response("Rival One", "Rival Two", "Brew & Bloom Cafe");
    },
    saveScanFn: async (scan) => {
      saved.push(scan);
      return { id: 99, createdAt: "2026-11-03T10:00:05Z" };
    },
    now: () => NOW,
    ...overrides,
  };
}

const confirm3 = { size: 3, radiusM: 1000, confirmCredits: 9 };

async function rejectsWith(promise, status, pattern) {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof GeoScanError, `expected GeoScanError, got ${err?.name}: ${err?.message}`);
    assert.equal(err.status, status);
    if (pattern) assert.match(err.message, pattern);
    return true;
  });
}

describe("helpers", () => {
  test("cooldown is 24 hours from the last scan and never longer", () => {
    assert.equal(GEO_SCAN_COOLDOWN_MS, 24 * HOUR);
    assert.equal(scanCooldownRemainingMs(null, NOW), 0);
    assert.equal(scanCooldownRemainingMs(new Date(NOW - 5 * HOUR), NOW), 19 * HOUR);
    assert.equal(scanCooldownRemainingMs(new Date(NOW - 25 * HOUR), NOW), 0);
    assert.equal(scanCooldownRemainingMs(new Date(NOW + 3 * HOUR), NOW), 24 * HOUR, "a clock a little ahead is capped");
  });

  test("the wait is written in hours and minutes, rounded up", () => {
    assert.equal(formatScanWait(19 * HOUR), "19 hours");
    assert.equal(formatScanWait(1 * HOUR), "1 hour");
    assert.equal(formatScanWait(HOUR + 20 * 60000), "1 hour 20 minutes");
    assert.equal(formatScanWait(45 * 60000), "45 minutes");
    assert.equal(formatScanWait(1), "1 minute");
    assert.equal(formatScanWait(0), "under a minute");
  });

  test("compactListings keeps the first five listings and only the fields the detail view shows", () => {
    const r = { local_results: Array.from({ length: 8 }, (_, i) => ({ ...listing(i + 1, `P${i + 1}`), phone: "x", website: "y", thumbnail: "z" })) };
    const out = compactListings(r);
    assert.equal(out.length, 5);
    assert.deepEqual(Object.keys(out[0]).sort(), ["position", "rating", "reviews", "title"]);
    assert.deepEqual(compactListings({}), []);
    assert.deepEqual(compactListings({ local_results: [{ title: "No position" }, { position: 1 }] }), []);
    assert.equal(compactListings({ local_results: [{ position: 1, title: "A" }] })[0].rating, null);
  });
});

describe("runGeoScan: a normal scan", () => {
  test("searches once per grid point at the right place, matches the business and stores every point", async () => {
    const d = deps();
    const out = await runGeoScan(7, confirm3, d);

    assert.equal(d.calls.length, 9);
    assert.ok(d.calls.every((c) => c.ctx.query === "cafe near me"));
    assert.ok(d.calls.every((c) => c.ctx.zoom === 14 || c.ctx.zoom === 15 || c.ctx.zoom === 13 || c.ctx.zoom === 16));
    const mid = d.calls.find((c) => c.point.row === 1 && c.point.col === 1).point;
    assert.deepEqual([mid.lat, mid.lng], [12.968, 79.1503], "the middle point is the query's own location");

    assert.equal(d.saved.length, 1);
    const { target, options, rows } = d.saved[0];
    assert.equal(target.id, 7);
    assert.deepEqual(options, { size: 3, radiusM: 1000 });
    assert.equal(rows.length, 9);
    for (const r of rows) {
      assert.equal(r.found, true);
      assert.equal(r.position, 3);
      assert.equal(r.failed, false);
      assert.equal(r.top.length, 3);
    }

    assert.equal(out.scanId, 99);
    assert.equal(out.businessName, "Brew & Bloom Cafe");
    assert.equal(out.gridSize, 3);
    assert.equal(out.searchCalls, 9);
    assert.equal(out.failedPoints, 0);
    assert.equal(out.summary.top3, 9);
    assert.equal(out.summary.top3Pct, 100);
  });

  test("a point where the business is missing is stored as not found, not as an error", async () => {
    const d = deps({
      searchFn: async (point) => (point.row === 0 ? response("Rival One", "Rival Two") : response("Brew & Bloom Cafe")),
    });
    const out = await runGeoScan(7, confirm3, d);
    const rows = d.saved[0].rows;
    const north = rows.filter((r) => r.row === 0);
    assert.ok(north.every((r) => r.found === false && r.position === null && r.failed === false));
    assert.ok(rows.filter((r) => r.row !== 0).every((r) => r.position === 1));
    assert.equal(out.summary.notRanked, 3);
    assert.equal(out.summary.top3, 6);
  });

  test("the default size is 5x5 (25 credits)", async () => {
    const d = deps();
    const out = await runGeoScan(7, { confirmCredits: 25 }, d);
    assert.equal(d.calls.length, 25);
    assert.equal(out.gridSize, 5);
    assert.equal(out.radiusM, 1500);
  });
});

describe("runGeoScan: guards that protect your credits", () => {
  test("it refuses to run unless the exact cost is confirmed", async () => {
    for (const confirmCredits of [undefined, 0, 25, "abc", 8]) {
      const d = deps();
      await rejectsWith(runGeoScan(7, { size: 3, radiusM: 1000, confirmCredits }, d), 400, /Confirm the cost: a 3 x 3 scan uses 9 search credits/);
      assert.equal(d.calls.length, 0, "no search was made");
    }
    const d = deps();
    await runGeoScan(7, { size: 3, confirmCredits: "9" }, d); // a number sent as text is fine
    assert.equal(d.calls.length, 9);
  });

  test("bad options are a 400 before anything else", async () => {
    const d = deps({ findTargetFn: async () => assert.fail("must not look the business up") });
    await rejectsWith(runGeoScan(7, { size: 4, confirmCredits: 16 }, d), 400, /size must be one of/);
    await rejectsWith(runGeoScan(7, { size: 3, radiusM: 5, confirmCredits: 9 }, d), 400, /radiusM/);
  });

  test("unknown business: 404. Not tracked on any query: 409", async () => {
    await rejectsWith(runGeoScan(7, confirm3, deps({ findTargetFn: async () => null })), 404, /No business with id 7/);
    const d = deps({ findTargetFn: async () => ({ ...TARGET, queryId: null }) });
    await rejectsWith(runGeoScan(7, confirm3, d), 409, /isn't tracked on any query/);
    assert.equal(d.calls.length, 0);
  });

  test("sample (demo) businesses are never scanned live", async () => {
    const d = deps({ findTargetFn: async () => ({ ...TARGET, isDemo: true }) });
    await rejectsWith(runGeoScan(7, confirm3, d), 409, new RegExp(DEMO_SCAN_MESSAGE));
    assert.equal(d.calls.length, 0);
    assert.equal(d.saved.length, 0);
  });

  test("within 24 hours of the last scan: 429 with how long to wait, and no search", async () => {
    const d = deps({ findTargetFn: async () => ({ ...TARGET, lastScanAt: new Date(NOW - 5 * HOUR) }) });
    await assert.rejects(runGeoScan(7, confirm3, d), (err) => {
      assert.equal(err.status, 429);
      assert.match(err.message, /scanned recently\. You can run another scan in 19 hours/);
      assert.equal(err.extra.retryAfterSeconds, 19 * 3600);
      return true;
    });
    assert.equal(d.calls.length, 0);

    const later = deps({ findTargetFn: async () => ({ ...TARGET, lastScanAt: new Date(NOW - 25 * HOUR) }) });
    await runGeoScan(7, confirm3, later);
    assert.equal(later.calls.length, 9);
  });

  test("a second scan for the same business while one is running is refused, then allowed again afterwards", async () => {
    let release;
    const gate = new Promise((r) => (release = r));
    const slow = deps({ searchFn: async () => { await gate; return response("Brew & Bloom Cafe"); } });
    const first = runGeoScan(7, confirm3, slow);
    await new Promise((r) => setTimeout(r, 10));
    await rejectsWith(runGeoScan(7, confirm3, deps()), 409, /already running/);
    release();
    await first;
    await runGeoScan(7, confirm3, deps());
  });

  test("the lock is released when a scan fails, so a retry works", async () => {
    await rejectsWith(runGeoScan(7, confirm3, deps({ searchFn: async () => { throw new Error("boom"); } })), 502);
    await runGeoScan(7, confirm3, deps());
  });
});

describe("runGeoScan: when searches fail", () => {
  test("a failing point is retried once, then stored as failed (never as not ranking), and the rest are kept", async () => {
    const attempts = new Map();
    const d = deps({
      searchFn: async (point) => {
        const key = `${point.row}:${point.col}`;
        attempts.set(key, (attempts.get(key) ?? 0) + 1);
        if (key === "0:0") throw new Error("Google hasn't returned any results for this query.");
        return response("Brew & Bloom Cafe");
      },
    });
    const out = await runGeoScan(7, confirm3, d);

    assert.equal(attempts.get("0:0"), 2, "retried once");
    assert.equal(out.searchCalls, 10, "9 points + 1 retry");
    assert.equal(out.failedPoints, 1);
    const bad = d.saved[0].rows.find((r) => r.row === 0 && r.col === 0);
    assert.deepEqual(
      { found: bad.found, position: bad.position, failed: bad.failed, top: bad.top },
      { found: false, position: null, failed: true, top: null }
    );
    assert.equal(d.saved[0].rows.filter((r) => !r.failed).length, 8);
    assert.equal(out.summary.failed, 1);
    assert.equal(out.summary.measured, 8);
    assert.equal(out.summary.top3Pct, 100, "the failed point is not counted against the business");
  });

  test("a point that fails once but works on the retry is stored normally", async () => {
    let first = true;
    const d = deps({
      searchFn: async () => {
        if (first) { first = false; throw new Error("temporary"); }
        return response("Brew & Bloom Cafe");
      },
      concurrency: 1,
    });
    const out = await runGeoScan(7, confirm3, d);
    assert.equal(out.failedPoints, 0);
    assert.equal(out.searchCalls, 10);
  });

  test("if every point fails, it is a 502 with the reason and nothing is saved", async () => {
    const d = deps({ searchFn: async () => { throw new Error("Your account has run out of searches."); } });
    await rejectsWith(runGeoScan(7, confirm3, d), 502, /The search failed: Your account has run out of searches\./);
    assert.equal(d.saved.length, 0);
  });

  test("a scan is not saved when the query's location is too close to a pole to scan", async () => {
    const d = deps({ findTargetFn: async () => ({ ...TARGET, lat: 89.5 }) });
    await rejectsWith(runGeoScan(7, confirm3, d), 409, /can't be scanned/);
    assert.equal(d.calls.length, 0);
  });
});
