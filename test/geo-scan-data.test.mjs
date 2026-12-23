import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { buildGeoScanView, loadGeoScan, listGeoScans } from "../lib/geo-scan-data.mjs";

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-11-03T10:00:00Z");

const business = { id: 7, name: "Brew & Bloom Cafe" };
const scanRow = { id: 4, gridSize: 3, radiusM: 1000, centerLat: 12.968, centerLng: 79.1503, isDemo: false, createdAt: "2026-11-02T10:00:00Z" };
const pt = (row, col, position, extra = {}) => ({
  row, col, lat: 12.9 + row / 100, lng: 79.1 + col / 100, position, found: position !== null, failed: false, top: [{ position: 1, title: "Rival", rating: 4.5, reviews: 300 }], ...extra,
});
const pointRows = [pt(0, 0, 1), pt(0, 1, 5), pt(0, 2, null), pt(1, 0, 12), pt(1, 1, 2), pt(1, 2, null, { failed: true, top: null }), pt(2, 0, 3), pt(2, 1, null), pt(2, 2, 25)];

describe("buildGeoScanView", () => {
  test("shapes a stored scan: bands, summary text, ISO date", () => {
    const v = buildGeoScanView({ business, queryText: "cafe", isDemo: false, scanRow, pointRows, lastScanAt: scanRow.createdAt }, { now: NOW });
    assert.deepEqual(v.business, business);
    assert.equal(v.scan.gridSize, 3);
    assert.equal(v.scan.createdAt, "2026-11-02T10:00:00.000Z");
    assert.equal(v.scan.points.length, 9);
    assert.deepEqual(v.scan.points.map((p) => p.band), ["top3", "top10", "none", "top20", "top3", "failed", "top3", "none", "none"]);
    assert.equal(v.scan.summary.failed, 1);
    assert.equal(v.scan.summary.measured, 8);
    assert.match(v.scan.summaryText, /^In the top 3 at 3 of 8 points \(38%\)/);
    assert.match(v.scan.summaryText, /1 point could not be checked\.$/);
  });

  test("a failed point never carries a rank, and a missing top list becomes an empty one", () => {
    const v = buildGeoScanView({ business, queryText: "cafe", isDemo: false, scanRow, pointRows: [pt(0, 0, 4, { failed: true, top: null })], lastScanAt: null }, { now: NOW });
    const p = v.scan.points[0];
    assert.equal(p.position, null);
    assert.equal(p.found, false);
    assert.equal(p.failed, true);
    assert.deepEqual(p.top, []);
  });

  test("no scan yet: scan is null and a scan can be started", () => {
    const v = buildGeoScanView({ business, queryText: "cafe", isDemo: false, scanRow: undefined, pointRows: [], lastScanAt: null }, { now: NOW });
    assert.equal(v.scan, null);
    assert.equal(v.canScan, true);
    assert.equal(v.cooldownRemainingMs, 0);
  });

  test("the options list the three sizes with their cost", () => {
    const v = buildGeoScanView({ business, queryText: "cafe", isDemo: false, lastScanAt: null }, { now: NOW });
    assert.deepEqual(v.options.sizes, [{ size: 3, credits: 9 }, { size: 5, credits: 25 }, { size: 7, credits: 49 }]);
    assert.equal(v.options.defaultSize, 5);
    assert.equal(v.options.defaultRadiusM, 1500);
  });

  test("within a day of the last real scan, a new one is not allowed", () => {
    const v = buildGeoScanView({ business, queryText: "cafe", isDemo: false, scanRow, pointRows, lastScanAt: new Date(NOW - 5 * HOUR) }, { now: NOW });
    assert.equal(v.canScan, false);
    assert.equal(v.cooldownRemainingMs, 19 * HOUR);
  });

  test("demo data can be viewed but never scanned, and has no cooldown", () => {
    const v = buildGeoScanView({ business, queryText: "cafe (demo)", isDemo: true, scanRow: { ...scanRow, isDemo: true }, pointRows, lastScanAt: new Date(NOW - HOUR) }, { now: NOW });
    assert.equal(v.isDemo, true);
    assert.equal(v.canScan, false);
    assert.equal(v.cooldownRemainingMs, 0);
    assert.equal(v.scan.isDemo, true);
  });
});

/** A tagged-template fake: returns canned rows for the first pattern that matches the SQL text. */
function fakeSql(rules) {
  const seen = [];
  const fn = async (strings, ...values) => {
    const text = strings.join("?");
    seen.push({ text, values });
    for (const [pattern, rows] of rules) if (pattern.test(text)) return typeof rows === "function" ? rows(values) : rows;
    throw new Error(`unexpected query: ${text.slice(0, 80)}`);
  };
  fn.seen = seen;
  return fn;
}

describe("loadGeoScan", () => {
  test("unknown business, and a business tracked on nothing", async () => {
    assert.deepEqual(await loadGeoScan(1, { sql: fakeSql([[/FROM businesses/, []]]) }), { kind: "no_business" });
    const r = await loadGeoScan(7, { sql: fakeSql([[/FROM businesses/, [business]], [/FROM tracking/, []]]) });
    assert.equal(r.kind, "untracked");
    assert.equal(r.business.name, business.name);
  });

  test("loads the newest scan with its points, and the cooldown from the newest real scan only", async () => {
    const sql = fakeSql([
      [/FROM businesses/, [business]],
      [/FROM tracking/, [{ queryText: "cafe", isDemo: false }]],
      [/FROM geo_scans\s+WHERE business_id = \? *\n?\s*ORDER BY/, [scanRow]],
      [/FROM geo_scan_points/, pointRows],
      [/max\(created_at\)/, [{ lastScanAt: new Date(NOW - 2 * HOUR) }]],
    ]);
    const r = await loadGeoScan(7, { sql, now: NOW });
    assert.equal(r.kind, "ok");
    assert.equal(r.view.scan.points.length, 9);
    assert.equal(r.view.cooldownRemainingMs, 22 * HOUR);
    const cooldownQuery = sql.seen.find((q) => /max\(created_at\)/.test(q.text));
    assert.match(cooldownQuery.text, /is_demo = false/, "demo scans don't count toward the cooldown");
  });

  test("a business with no scan returns scan: null without asking for points", async () => {
    const sql = fakeSql([
      [/FROM businesses/, [business]],
      [/FROM tracking/, [{ queryText: "cafe", isDemo: false }]],
      [/FROM geo_scans\s+WHERE business_id = \? *\n?\s*ORDER BY/, []],
      [/max\(created_at\)/, [{ lastScanAt: null }]],
    ]);
    const r = await loadGeoScan(7, { sql, now: NOW });
    assert.equal(r.view.scan, null);
    assert.ok(!sql.seen.some((q) => /FROM geo_scan_points/.test(q.text)));
  });
});

describe("loadGeoScan with a scan id (the scan picker)", () => {
  test("loads that scan, asking only for one that belongs to this business", async () => {
    const sql = fakeSql([
      [/FROM businesses/, [business]],
      [/FROM tracking/, [{ queryText: "cafe", isDemo: false }]],
      [/FROM geo_scans\s+WHERE business_id = \? AND id = \?/, (values) => (values[0] === 7 && values[1] === 4 ? [scanRow] : [])],
      [/FROM geo_scan_points/, pointRows],
      [/max\(created_at\)/, [{ lastScanAt: null }]],
    ]);
    const r = await loadGeoScan(7, { sql, now: NOW, scanId: 4 });
    assert.equal(r.kind, "ok");
    assert.equal(r.view.scan.id, 4);
    assert.deepEqual(sql.seen.find((q) => /AND id = \?/.test(q.text)).values, [7, 4]);
  });

  test("another business's scan, or one that doesn't exist, is no_scan", async () => {
    const sql = fakeSql([
      [/FROM businesses/, [business]],
      [/FROM tracking/, [{ queryText: "cafe", isDemo: false }]],
      [/AND id = \?/, []],
    ]);
    const r = await loadGeoScan(7, { sql, now: NOW, scanId: 99 });
    assert.equal(r.kind, "no_scan");
    assert.ok(!sql.seen.some((q) => /FROM geo_scan_points/.test(q.text)));
  });
});

describe("listGeoScans", () => {
  test("every scan for the business, newest first, read with SELECTs only", async () => {
    const sql = fakeSql([
      [/FROM businesses/, [business]],
      [
        /FROM geo_scans s/,
        [
          { id: 9, createdAt: "2026-11-02T10:00:00Z", gridSize: 5, radiusM: 1500, centerLat: 12.968, centerLng: 79.1503, isDemo: true, measured: "25", top3: "6", avgRank: "7.25" },
          { id: 4, createdAt: "2026-10-19T10:00:00Z", gridSize: 5, radiusM: 1500, centerLat: 12.968, centerLng: 79.1503, isDemo: true, measured: "25", top3: "3", avgRank: null },
        ],
      ],
    ]);
    const scans = await listGeoScans(7, { sql });
    assert.deepEqual(scans.map((x) => [x.id, x.top3Share, x.avgRank]), [[9, 0.24, 7.3], [4, 0.12, null]]);
    assert.ok(sql.seen.every((q) => /^\s*SELECT/i.test(q.text)));
    assert.match(sql.seen[1].text, /NOT p\.failed/, "failed points are left out of the share and the average");
  });

  test("unknown business is null", async () => {
    assert.equal(await listGeoScans(1, { sql: fakeSql([[/FROM businesses/, []]]) }), null);
  });
});
