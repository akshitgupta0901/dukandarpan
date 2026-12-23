import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { heatmapCell, cellAriaLabel, listingsAtPoint, listingsAbove, describeCell, formatRadius, formatCoords, RADIUS_CHOICES } from "../lib/geo-grid-view.mjs";
import { MIN_RADIUS_M, MAX_RADIUS_M } from "../lib/geo-grid.mjs";

const top = [
  { position: 1, title: "Mocha Meadow Cafe", rating: 4.6, reviews: 480 },
  { position: 2, title: "Kettle & Crumb", rating: 4.5, reviews: 365 },
  { position: 3, title: "Latte Lane Cafe", rating: 4.4, reviews: 290 },
  { position: 4, title: "Brew & Bloom Cafe", rating: 4.0, reviews: 20 },
  { position: 5, title: "Cuppa Cottage", rating: 4.1, reviews: 175 },
];
const at = (position, extra = {}) => ({ row: 1, col: 2, position, found: position !== null, failed: false, top, ...extra });

describe("heatmapCell", () => {
  test("uses the same tones as the rank badges and always shows the rank as text", () => {
    assert.deepEqual(heatmapCell(at(1)), { tone: "gold", text: "1", label: "rank 1" });
    assert.equal(heatmapCell(at(3)).tone, "green");
    assert.equal(heatmapCell(at(4)).tone, "amber");
    assert.equal(heatmapCell(at(10)).tone, "amber");
    assert.equal(heatmapCell(at(11)).tone, "neutral");
    assert.equal(heatmapCell(at(20)).text, "20");
  });

  test("not in the top 20 is crimson with a dash, and a failed point is muted and says n/a", () => {
    assert.deepEqual(heatmapCell(at(null)), { tone: "crimson", text: "–", label: "not in the top 20" });
    assert.deepEqual(heatmapCell(at(null, { failed: true })), { tone: "muted", text: "n/a", label: "could not be checked" });
    assert.equal(heatmapCell(at(21)).tone, "crimson");
  });

  test("the screen-reader label says where the cell is", () => {
    assert.equal(cellAriaLabel(at(4), 5), "Row 2 of 5, column 3: rank 4");
    assert.equal(cellAriaLabel(at(null), 5), "Row 2 of 5, column 3: not in the top 20");
  });
});

describe("listings at a point", () => {
  test("the business's own row is flagged, only when it ranks in the stored list", () => {
    assert.deepEqual(listingsAtPoint(at(4)).filter((e) => e.isYou).map((e) => e.title), ["Brew & Bloom Cafe"]);
    assert.equal(listingsAtPoint(at(null)).filter((e) => e.isYou).length, 0);
    assert.deepEqual(listingsAtPoint({ row: 0, col: 0, position: null, found: false, failed: false }), []);
  });

  test("listings above are those with a better rank, and all of them when the business is not ranked", () => {
    assert.deepEqual(listingsAbove(at(4)).map((e) => e.position), [1, 2, 3]);
    assert.equal(listingsAbove(at(1)).length, 0);
    assert.equal(listingsAbove(at(null)).length, 5);
  });
});

describe("describeCell", () => {
  test("rank #1, a rank with names, a rank past the stored list, not ranked, and failed", () => {
    assert.equal(describeCell(at(1)), "You rank #1 at this point.");
    assert.equal(describeCell(at(4)), "You rank #4 here. 3 listings rank above you: Mocha Meadow Cafe, Kettle & Crumb and Latte Lane Cafe.");
    assert.equal(describeCell(at(2, { top: top.slice(0, 5) })), "You rank #2 here. 1 listing ranks above you: Mocha Meadow Cafe.");
    assert.equal(
      describeCell(at(12)),
      "You rank #12 here. 11 listings rank above you: Mocha Meadow Cafe, Kettle & Crumb, Latte Lane Cafe, Brew & Bloom Cafe and Cuppa Cottage and 6 more."
    );
    assert.match(describeCell(at(null)), /^You are not in the top 20 here\. The top listings here are Mocha Meadow Cafe, /);
    assert.equal(describeCell(at(null, { failed: true })), "This point could not be checked, so nothing is known about it.");
    assert.equal(describeCell(at(null, { top: [] })), "You are not in the top 20 here.");
    assert.match(describeCell(at(6, { top: [] })), /\(names not stored\)\.$/);
  });
});

describe("formatting", () => {
  test("radius and coordinates", () => {
    assert.equal(formatRadius(500), "500 m");
    assert.equal(formatRadius(1500), "1.5 km");
    assert.equal(formatRadius(5000), "5 km");
    assert.equal(formatCoords(12.968, 79.1503), "12.9680, 79.1503");
  });

  test("every radius the picker offers is one the API accepts", () => {
    for (const r of RADIUS_CHOICES) assert.ok(r >= MIN_RADIUS_M && r <= MAX_RADIUS_M, String(r));
    assert.ok(RADIUS_CHOICES.includes(1500), "the default radius is offered");
  });
});
