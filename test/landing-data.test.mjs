import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { sparklinePath, buildLandingDemo } from "../lib/landing-data.mjs";
import { chooseHeroMode, HERO_3D_MIN_WIDTH } from "../lib/hero-mode.mjs";

describe("sparklinePath", () => {
  test("rank 1 is at the top edge, the worst is at the bottom edge, and the line spans the width", () => {
    const { d, first, last } = sparklinePath([1, 21], { width: 300, height: 80, pad: 6 });
    assert.deepEqual(first, { x: 6, y: 6 });
    assert.deepEqual(last, { x: 294, y: 74 });
    assert.equal(d, "M6 6 L294 74");
  });

  test("a missing rank is drawn at the bottom, and out-of-range values are clamped", () => {
    const { last } = sparklinePath([5, null], { width: 100, height: 50, pad: 5 });
    assert.equal(last.y, 45);
    const clamped = sparklinePath([0, 99], { width: 100, height: 50, pad: 5 });
    assert.equal(clamped.first.y, 5);
    assert.equal(clamped.last.y, 45);
  });

  test("handles no points and a single point", () => {
    assert.deepEqual(sparklinePath([]), { d: "", first: null, last: null });
    const one = sparklinePath([3], { width: 100, height: 50, pad: 5 });
    assert.equal(one.first.x, 5);
    assert.equal(one.d, `M5 ${one.first.y}`);
  });
});

describe("buildLandingDemo", () => {
  const demo = buildLandingDemo();

  test("is deterministic", () => {
    assert.deepEqual(buildLandingDemo(), demo);
  });

  test("tells the demo story: 30 days, the hero climbs, a 5x5 grid with a mix of strong and weak points", () => {
    assert.equal(demo.businessName, "Brew & Bloom Cafe");
    assert.equal(demo.days, 30);
    assert.equal(demo.ranks.length, 30);
    assert.ok(demo.currentRank < demo.startRank, `from #${demo.startRank} to #${demo.currentRank}`);
    assert.equal(demo.placesGained, demo.startRank - demo.currentRank);
    assert.ok(demo.bestRank <= demo.currentRank);
    assert.equal(demo.grid.cells.length, 25);
    assert.ok(demo.grid.summary.top3 > 0 && demo.grid.summary.notRanked >= 1);
    assert.ok(demo.spark.d.startsWith("M"));
    for (const c of demo.grid.cells) assert.ok(["gold", "green", "amber", "neutral", "crimson", "muted"].includes(c.tone));
    // enough for the 3D terrain (lib/geo-terrain.mjs) to size each pillar
    for (const c of demo.grid.cells) assert.equal(typeof c.found, "boolean");
    assert.ok(demo.grid.cells.some((c) => c.found && Number.isInteger(c.position)));
  });

  test("everything is plain data, so a server page can pass it to a client component", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(demo)), demo);
  });
});

describe("chooseHeroMode", () => {
  test("3D only on a wide enough screen, with motion allowed and WebGL available", () => {
    assert.equal(chooseHeroMode({ width: 1280, reduceMotion: false, webgl: true }), "3d");
    assert.equal(chooseHeroMode({ width: HERO_3D_MIN_WIDTH, reduceMotion: false, webgl: true }), "3d");
    assert.equal(chooseHeroMode({ width: HERO_3D_MIN_WIDTH - 1, reduceMotion: false, webgl: true }), "static");
    assert.equal(chooseHeroMode({ width: 1280, reduceMotion: true, webgl: true }), "static");
    assert.equal(chooseHeroMode({ width: 1280, reduceMotion: false, webgl: false }), "static");
    assert.equal(chooseHeroMode({ width: undefined, reduceMotion: false, webgl: true }), "static");
  });
});
