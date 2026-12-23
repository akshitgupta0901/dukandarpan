import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { scanListItem, canCompare, pointChange, compareScans, describeChanges, changeCell } from "../lib/geo-scan-compare.mjs";

const pt = (row, col, position, extra = {}) => ({ row, col, position, found: position !== null, failed: false, ...extra });
const scan = (id, positions, extra = {}) => ({
  id,
  gridSize: 3,
  radiusM: 1500,
  centerLat: 12.968,
  centerLng: 79.1503,
  points: positions.flatMap((r, row) => r.map((p, col) => pt(row, col, p))),
  ...extra,
});

describe("scanListItem", () => {
  test("share of points in the top 3 and average rank where found", () => {
    const item = scanListItem({ id: 4, createdAt: "2026-10-07T17:19:13Z", gridSize: 5, radiusM: 1500, centerLat: 1, centerLng: 2, isDemo: true, measured: "24", top3: "8", avgRank: "6.4583" });
    assert.deepEqual(item, { id: 4, createdAt: "2026-10-07T17:19:13.000Z", gridSize: 5, radiusM: 1500, centerLat: 1, centerLng: 2, isDemo: true, top3Share: 8 / 24, avgRank: 6.5 });
  });

  test("a scan where every point failed or nothing was found has no numbers", () => {
    const item = scanListItem({ id: 1, createdAt: "2026-10-07T00:00:00Z", gridSize: 3, radiusM: 500, measured: 0, top3: 0, avgRank: null });
    assert.equal(item.top3Share, null);
    assert.equal(item.avgRank, null);
  });
});

describe("canCompare", () => {
  test("same grid, centre and area", () => {
    assert.deepEqual(canCompare(scan(1, [[1]]), scan(2, [[1]])), { ok: true });
    assert.deepEqual(canCompare(scan(1, [[1]]), scan(2, [[1]], { centerLat: 12.96805 })), { ok: true }); // a few metres apart
  });

  test("different grid sizes, centres or areas are refused with a reason", () => {
    assert.match(canCompare(scan(1, [[1]]), scan(2, [[1]], { gridSize: 5 })).reason, /3 × 3 and the other 5 × 5/);
    assert.match(canCompare(scan(1, [[1]]), scan(2, [[1]], { centerLng: 79.2 })).reason, /centred on different places/);
    assert.match(canCompare(scan(1, [[1]]), scan(2, [[1]], { radiusM: 2500 })).reason, /cover different areas/);
    assert.match(canCompare(scan(1, [[1]]), scan(1, [[1]])).reason, /different scan/);
    assert.equal(canCompare(null, scan(1, [[1]])).ok, false);
  });
});

describe("pointChange", () => {
  test("better, worse and same", () => {
    assert.deepEqual(pointChange(pt(0, 0, 8), pt(0, 0, 3)), { status: "better", from: 8, to: 3, delta: 5 });
    assert.deepEqual(pointChange(pt(0, 0, 3), pt(0, 0, 8)), { status: "worse", from: 3, to: 8, delta: -5 });
    assert.equal(pointChange(pt(0, 0, 4), pt(0, 0, 4)).status, "same");
  });

  test("into and out of the top 20", () => {
    assert.deepEqual(pointChange(pt(0, 0, null), pt(0, 0, 12)), { status: "new", from: null, to: 12, delta: null });
    assert.deepEqual(pointChange(pt(0, 0, 12), pt(0, 0, null)), { status: "lost", from: 12, to: null, delta: null });
    assert.deepEqual(pointChange(pt(0, 0, null), pt(0, 0, null)), { status: "same", from: null, to: null, delta: 0 });
    assert.equal(pointChange(pt(0, 0, 5), pt(0, 0, 25, { found: true })).status, "lost"); // past 20 reads as out
  });

  test("a failed point on either side can't be compared", () => {
    assert.equal(pointChange(pt(0, 0, null, { failed: true }), pt(0, 0, 3)).status, "unknown");
    assert.equal(pointChange(pt(0, 0, 3), pt(0, 0, null, { failed: true })).status, "unknown");
    assert.equal(pointChange(undefined, pt(0, 0, 3)).status, "unknown");
  });
});

describe("compareScans", () => {
  test("cells, counts and the one-line summary", () => {
    const older = scan(1, [[5, 5, null], [9, 3, 7], [2, 2, 12]]);
    const newer = scan(2, [[2, 5, 15], [4, 3, null], [3, 1, 12]]);
    newer.points[8] = pt(2, 2, null, { failed: true });
    const out = compareScans(older, newer);
    assert.equal(out.ok, true);
    assert.deepEqual(out.counts, { better: 3, same: 2, worse: 1, new: 1, lost: 1, unknown: 1 });
    assert.equal(out.summary, "Better at 3 points, worse at 1, newly in the top 20 at 1, lost from the top 20 at 1. 1 point could not be compared.");
    assert.deepEqual(out.cells[0], { row: 0, col: 0, status: "better", from: 5, to: 2, delta: 3 });
  });

  test("incompatible scans return the reason instead of cells", () => {
    const out = compareScans(scan(1, [[1]]), scan(2, [[1]], { gridSize: 5 }));
    assert.equal(out.ok, false);
    assert.match(out.reason, /don't line up/);
  });

  test("the plan's example wording", () => {
    assert.equal(describeChanges({ better: 9, worse: 3, same: 13, new: 0, lost: 0, unknown: 0 }), "Better at 9 points, worse at 3.");
    assert.equal(describeChanges({ better: 1, worse: 0, same: 0, new: 0, lost: 0, unknown: 0 }), "Better at 1 point, worse at 0.");
  });
});

test("changeCell: short text for the cell, a full sentence for screen readers", () => {
  assert.deepEqual(changeCell({ status: "better", from: 8, to: 3, delta: 5 }), { text: "+5", label: "better, #8 to #3" });
  assert.deepEqual(changeCell({ status: "worse", from: 3, to: 8, delta: -5 }), { text: "-5", label: "worse, #3 to #8" });
  assert.equal(changeCell({ status: "new", to: 12 }).text, "new");
  assert.equal(changeCell({ status: "lost", from: 12 }).text, "lost");
  assert.equal(changeCell({ status: "same", from: 4, to: 4, delta: 0 }).label, "same, #4 both times");
  assert.equal(changeCell({ status: "same", from: null, to: null, delta: 0 }).label, "not in the top 20 either time");
  assert.equal(changeCell({ status: "unknown" }).text, "n/a");
});
