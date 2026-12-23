import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { generateDemoGeoScan, generateDemoScanHistory, DEMO_SCAN_GAP_DAYS } from "../lib/demo-geo-scan.mjs";
import { compareScans } from "../lib/geo-scan-compare.mjs";
import { generateDemoData, HERO_NAME } from "../lib/demo-data.mjs";
import { summarizeGrid } from "../lib/geo-grid.mjs";

const data = generateDemoData({ endDate: "2026-11-03T00:00:00Z" });
const listings = data.days.at(-1).payload.local_results;
const input = { center: { lat: data.query.lat, lng: data.query.lng }, listings, heroName: HERO_NAME };

describe("generateDemoGeoScan", () => {
  test("is deterministic: the same input gives the same scan", () => {
    assert.deepEqual(generateDemoGeoScan(input), generateDemoGeoScan(input));
  });

  test("makes a 5x5 scan at 1500 m by default, with every point well-formed", () => {
    const scan = generateDemoGeoScan(input);
    assert.equal(scan.size, 5);
    assert.equal(scan.radiusM, 1500);
    assert.equal(scan.points.length, 25);
    for (const p of scan.points) {
      assert.equal(p.failed, false);
      assert.equal(p.found, p.position !== null);
      if (p.found) assert.ok(Number.isInteger(p.position) && p.position >= 1 && p.position <= 20);
      assert.equal(p.top.length, 5);
      assert.deepEqual(p.top.map((t) => t.position), [1, 2, 3, 4, 5]);
    }
  });

  test("tells the story: strong in the middle, weaker to the south-east, out of the top 20 in the far corner", () => {
    const scan = generateDemoGeoScan(input);
    const at = (r, c) => scan.points.find((p) => p.row === r && p.col === c);
    assert.ok(at(2, 2).position <= 4, `middle rank was ${at(2, 2).position}`);
    assert.ok(at(2, 2).position < at(2, 4).position, "weaker to the east");
    assert.ok(at(2, 2).position < at(4, 2).position, "weaker to the south");
    assert.equal(at(4, 4).found, false, "not in the top 20 in the south-east corner");
    const s = summarizeGrid(scan.points);
    assert.ok(s.top3Pct > 0 && s.top3Pct < 100, "a mix of strong and weak points");
    assert.ok(s.notRanked >= 1);
  });

  test("the hero appears in the top list exactly where it ranks in the top five, and nowhere else", () => {
    for (const p of generateDemoGeoScan(input).points) {
      const heroEntries = p.top.filter((t) => t.title === HERO_NAME);
      if (p.found && p.position <= 5) {
        assert.equal(heroEntries.length, 1);
        assert.equal(heroEntries[0].position, p.position);
      } else {
        assert.equal(heroEntries.length, 0);
      }
    }
  });

  test("rivals are real demo listings, never repeated within one list", () => {
    const names = new Set(listings.map((l) => l.title));
    for (const p of generateDemoGeoScan(input).points) {
      for (const t of p.top) assert.ok(names.has(t.title), t.title);
      assert.equal(new Set(p.top.map((t) => t.title)).size, 5);
    }
  });

  test("works for the other grid sizes and rejects a bad one", () => {
    assert.equal(generateDemoGeoScan({ ...input, size: 3 }).points.length, 9);
    assert.equal(generateDemoGeoScan({ ...input, size: 7 }).points.length, 49);
    assert.throws(() => generateDemoGeoScan({ ...input, size: 4 }), /size must be one of/);
  });
});

describe("generateDemoScanHistory", () => {
  const endTime = "2026-11-03T00:00:00.000Z";
  const history = generateDemoScanHistory({ ...input, endTime });
  const asScan = ({ scan }) => ({ gridSize: scan.size, radiusM: scan.radiusM, centerLat: scan.center.lat, centerLng: scan.center.lng, points: scan.points });

  test("two scans, oldest first, two weeks apart, the latest matching the single demo scan", () => {
    assert.equal(history.length, 2);
    assert.equal(history[1].createdAt, endTime);
    assert.equal(Date.parse(history[1].createdAt) - Date.parse(history[0].createdAt), DEMO_SCAN_GAP_DAYS * 24 * 60 * 60 * 1000);
    assert.deepEqual(history[1].scan, generateDemoGeoScan(input));
    assert.deepEqual(generateDemoScanHistory({ ...input, endTime }), history, "deterministic");
  });

  test("they can be compared, and the change is mixed: mostly better, worse in the far east", () => {
    const out = compareScans(asScan(history[0]), asScan(history[1]));
    assert.equal(out.ok, true);
    assert.ok(out.counts.better > out.counts.worse, `better ${out.counts.better}, worse ${out.counts.worse}`);
    assert.ok(out.counts.worse + out.counts.lost >= 1, "something got worse");
    const east = out.cells.filter((c) => c.col === 4);
    assert.ok(east.some((c) => c.status === "worse" || c.status === "lost"));
  });
});
