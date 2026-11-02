import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  GRID_SIZES,
  DEFAULT_GRID_SIZE,
  DEFAULT_RADIUS_M,
  gridCredits,
  gridSizeOptions,
  validateGridOptions,
  gridSpacingM,
  zoomForSpacing,
  buildGridPoints,
  positionBand,
  summarizeGrid,
  describeSummary,
  GeoGridError,
} from "../lib/geo-grid.mjs";
import { mapWithConcurrency } from "../lib/concurrency.mjs";

// Haversine distance in metres, to check the grid is really the size it claims on the ground.
function distanceM(a, b) {
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

describe("cost and options", () => {
  test("a scan costs one search per grid point", () => {
    assert.equal(gridCredits(3), 9);
    assert.equal(gridCredits(5), 25);
    assert.equal(gridCredits(7), 49);
    assert.deepEqual(gridSizeOptions(), [
      { size: 3, credits: 9 },
      { size: 5, credits: 25 },
      { size: 7, credits: 49 },
    ]);
  });

  test("blank options fall back to 5x5 and 1500 m", () => {
    assert.deepEqual(validateGridOptions(), { size: DEFAULT_GRID_SIZE, radiusM: DEFAULT_RADIUS_M });
    assert.deepEqual(validateGridOptions({ size: "", radiusM: null }), { size: 5, radiusM: 1500 });
    assert.equal(DEFAULT_GRID_SIZE, 5);
  });

  test("accepts allowed values, including numbers sent as strings", () => {
    assert.deepEqual(validateGridOptions({ size: "7", radiusM: "2500" }), { size: 7, radiusM: 2500 });
    for (const size of GRID_SIZES) assert.equal(validateGridOptions({ size }).size, size);
  });

  test("rejects a size or radius outside the allowed set", () => {
    assert.throws(() => validateGridOptions({ size: 4 }), GeoGridError);
    assert.throws(() => validateGridOptions({ size: 9 }), /size must be one of: 3, 5, 7/);
    assert.throws(() => validateGridOptions({ radiusM: 100 }), /radiusM must be a whole number from 500 to 10000/);
    assert.throws(() => validateGridOptions({ radiusM: 50000 }), GeoGridError);
    assert.throws(() => validateGridOptions({ radiusM: 1500.5 }), GeoGridError);
    assert.throws(() => validateGridOptions({ radiusM: "abc" }), GeoGridError);
  });

  test("the zoom tightens as the points get closer together", () => {
    assert.equal(zoomForSpacing(gridSpacingM({ size: 7, radiusM: 500 })), 16); // 167 m apart
    assert.equal(zoomForSpacing(gridSpacingM({ size: 5, radiusM: 1500 })), 15); // 750 m apart
    assert.equal(zoomForSpacing(gridSpacingM({ size: 5, radiusM: 4000 })), 14); // 2000 m apart
    assert.equal(zoomForSpacing(gridSpacingM({ size: 3, radiusM: 10000 })), 13); // 10000 m apart
  });
});

describe("buildGridPoints", () => {
  const center = { lat: 12.968, lng: 79.1503 };

  test("makes size x size points, row by row, numbered from the north-west corner", () => {
    const points = buildGridPoints({ ...center, size: 5, radiusM: 1500 });
    assert.equal(points.length, 25);
    assert.deepEqual(points.slice(0, 6).map((p) => [p.row, p.col]), [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 0]]);
    assert.deepEqual([points[24].row, points[24].col], [4, 4]);
  });

  test("the middle point of an odd grid is exactly the centre", () => {
    for (const size of GRID_SIZES) {
      const points = buildGridPoints({ ...center, size, radiusM: 2000 });
      const mid = (size - 1) / 2;
      const p = points.find((q) => q.row === mid && q.col === mid);
      assert.equal(p.lat, center.lat);
      assert.equal(p.lng, center.lng);
    }
  });

  test("north is up and east is right", () => {
    const points = buildGridPoints({ ...center, size: 3, radiusM: 1000 });
    const nw = points[0];
    const se = points[8];
    assert.ok(nw.lat > center.lat && nw.lng < center.lng, "row 0, col 0 is north-west");
    assert.ok(se.lat < center.lat && se.lng > center.lng, "last point is south-east");
  });

  test("the grid is the size it claims on the ground, at the equator and at higher latitudes", () => {
    for (const lat of [0, 12.968, 51.5, 64]) {
      const points = buildGridPoints({ lat, lng: 10, size: 5, radiusM: 2000 });
      const at = (r, c) => points.find((p) => p.row === r && p.col === c);
      const spacing = gridSpacingM({ size: 5, radiusM: 2000 }); // 1000 m
      assert.ok(Math.abs(distanceM(at(2, 2), at(2, 3)) - spacing) < 5, `east-west spacing at lat ${lat}`);
      assert.ok(Math.abs(distanceM(at(2, 2), at(3, 2)) - spacing) < 5, `north-south spacing at lat ${lat}`);
      assert.ok(Math.abs(distanceM(at(2, 2), at(0, 2)) - 2000) < 10, `centre to the northern edge at lat ${lat}`);
    }
  });

  test("is deterministic and rounds to 6 decimals", () => {
    const a = buildGridPoints({ ...center, size: 5, radiusM: 1500 });
    const b = buildGridPoints({ ...center, size: 5, radiusM: 1500 });
    assert.deepEqual(a, b);
    for (const p of a) assert.equal(p.lat, Math.round(p.lat * 1e6) / 1e6);
  });

  test("rejects bad input", () => {
    assert.throws(() => buildGridPoints({ lat: NaN, lng: 1, size: 5, radiusM: 1500 }), GeoGridError);
    assert.throws(() => buildGridPoints({ lat: 89, lng: 1, size: 5, radiusM: 1500 }), /poles/);
    assert.throws(() => buildGridPoints({ ...center, size: 6, radiusM: 1500 }), GeoGridError);
  });
});

describe("positionBand and summarizeGrid", () => {
  const pt = (position, found = position !== null, failed = false) => ({ position, found, failed });

  test("bands follow the same cut-offs as the rank badges", () => {
    assert.equal(positionBand(pt(1)), "top3");
    assert.equal(positionBand(pt(3)), "top3");
    assert.equal(positionBand(pt(4)), "top10");
    assert.equal(positionBand(pt(10)), "top10");
    assert.equal(positionBand(pt(11)), "top20");
    assert.equal(positionBand(pt(20)), "top20");
    assert.equal(positionBand(pt(21)), "none");
    assert.equal(positionBand(pt(null)), "none");
    assert.equal(positionBand(pt(null, false, true)), "failed");
    assert.equal(positionBand(pt(2, true, true)), "failed", "a failed point is never read as a rank");
  });

  test("summary counts, percentages and the rank range", () => {
    const s = summarizeGrid([pt(1), pt(2), pt(5), pt(12), pt(null), pt(null), pt(3), pt(8)]);
    assert.equal(s.total, 8);
    assert.equal(s.measured, 8);
    assert.equal(s.top3, 3);
    assert.equal(s.top10, 5);
    assert.equal(s.ranked, 6);
    assert.equal(s.notRanked, 2);
    assert.equal(s.top3Pct, 38);
    assert.equal(s.top10Pct, 63);
    assert.equal(s.rankedPct, 75);
    assert.equal(s.bestPosition, 1);
    assert.equal(s.worstPosition, 12);
    assert.equal(s.averagePosition, 5.2); // (1+2+5+12+3+8) / 6
  });

  test("failed points are left out of the percentages", () => {
    const s = summarizeGrid([pt(1), pt(null), pt(null, false, true), pt(null, false, true)]);
    assert.equal(s.total, 4);
    assert.equal(s.failed, 2);
    assert.equal(s.measured, 2);
    assert.equal(s.top3Pct, 50);
    assert.equal(s.rankedPct, 50);
  });

  test("an all-failed or empty scan has no percentages and no average", () => {
    for (const points of [[], [pt(null, false, true)]]) {
      const s = summarizeGrid(points);
      assert.equal(s.top3Pct, null);
      assert.equal(s.averagePosition, null);
      assert.equal(s.bestPosition, null);
      assert.equal(describeSummary(s), null);
    }
  });

  test("the summary sentence is plain and mentions failed points", () => {
    const text = describeSummary(summarizeGrid([pt(1), pt(2), pt(7), pt(null), pt(null, false, true)]));
    assert.equal(text, "In the top 3 at 2 of 4 points (50%), ranked somewhere in the top 20 at 75%. 1 point could not be checked.");
    assert.equal(
      describeSummary(summarizeGrid([pt(null), pt(null)])),
      "In the top 3 at 0 of 2 points (0%), not in the top 20 at any point."
    );
  });
});

describe("mapWithConcurrency", () => {
  test("returns results in input order and never exceeds the limit", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapWithConcurrency([30, 5, 20, 1, 10, 15, 2], 3, async (ms, i) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, ms));
      running--;
      return `item${i}`;
    });
    assert.deepEqual(out, ["item0", "item1", "item2", "item3", "item4", "item5", "item6"]);
    assert.equal(peak, 3);
  });

  test("handles empty input and a limit larger than the list", async () => {
    assert.deepEqual(await mapWithConcurrency([], 5, async () => 1), []);
    assert.deepEqual(await mapWithConcurrency([1, 2], 10, async (x) => x * 2), [2, 4]);
  });
});
