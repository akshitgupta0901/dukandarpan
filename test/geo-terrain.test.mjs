import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  pillarHeight,
  terrainLayout,
  toneColor,
  chooseGeoView,
  TONE_COLORS,
  PILLAR_MAX,
  PILLAR_MIN,
  PILLAR_MISSING,
  PILLAR_FAILED,
} from "../lib/geo-terrain.mjs";
import { MAPS_RESULTS_LIMIT } from "../lib/rank-limit.mjs";
import { TONES } from "../lib/rank-badge.mjs";

const ranked = (position) => ({ position, found: true, failed: false });

describe("pillar height", () => {
  test("#1 is the tallest and the last tracked rank the shortest ranked pillar", () => {
    assert.equal(pillarHeight(ranked(1)), PILLAR_MAX);
    assert.ok(Math.abs(pillarHeight(ranked(MAPS_RESULTS_LIMIT)) - PILLAR_MIN) < 1e-9);
  });

  test("a better rank is never shorter", () => {
    for (let p = 1; p < MAPS_RESULTS_LIMIT; p++) assert.ok(pillarHeight(ranked(p)) > pillarHeight(ranked(p + 1)), `rank ${p}`);
  });

  test("not ranking and not checked sit below every ranked pillar, and are told apart", () => {
    const missing = pillarHeight({ position: null, found: false, failed: false });
    const failed = pillarHeight({ position: null, found: false, failed: true });
    assert.equal(missing, PILLAR_MISSING);
    assert.equal(failed, PILLAR_FAILED);
    assert.ok(failed < missing && missing < PILLAR_MIN);
    assert.equal(pillarHeight(ranked(MAPS_RESULTS_LIMIT + 1)), PILLAR_MISSING);
    assert.equal(pillarHeight({ position: 3, found: true, failed: true }), PILLAR_FAILED);
    assert.equal(pillarHeight(null), PILLAR_FAILED);
  });
});

describe("terrain layout", () => {
  const points = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) points.push({ row, col, ...ranked(1 + row + col) });

  test("is centred, north at the back, east to the right", () => {
    const cells = terrainLayout(points, 3);
    const nw = cells.find((c) => c.row === 0 && c.col === 0);
    const se = cells.find((c) => c.row === 2 && c.col === 2);
    const middle = cells.find((c) => c.row === 1 && c.col === 1);
    assert.deepEqual([nw.x, nw.z], [-1, -1]);
    assert.deepEqual([se.x, se.z], [1, 1]);
    assert.deepEqual([middle.x, middle.z, middle.ring], [0, 0, 0]);
    assert.equal(middle.isCenter, true);
    assert.equal(cells.filter((c) => c.isCenter).length, 1);
  });

  test("carries the same tone and text as the flat heatmap", () => {
    const cells = terrainLayout(
      [
        { row: 0, col: 0, ...ranked(1) },
        { row: 0, col: 1, position: null, found: false, failed: false },
        { row: 0, col: 2, position: null, found: false, failed: true },
      ],
      3
    );
    assert.deepEqual(
      cells.map((c) => [c.tone, c.text]),
      [
        ["gold", "#1"],
        ["crimson", "–"],
        ["muted", "n/a"],
      ]
    );
  });

  test("spacing scales positions and an empty scan gives no cells", () => {
    assert.equal(terrainLayout(points, 3, { spacing: 2 }).find((c) => c.row === 0 && c.col === 0).x, -2);
    assert.deepEqual(terrainLayout(undefined, 5), []);
  });
});

describe("tone colours", () => {
  test("every rank tone has a colour in both themes", () => {
    for (const theme of ["light", "dark"]) for (const tone of TONES) assert.match(TONE_COLORS[theme][tone], /^#[0-9a-f]{6}$/);
    assert.equal(toneColor("gold", "dark"), TONE_COLORS.dark.gold);
    assert.equal(toneColor("nonsense", "light"), TONE_COLORS.light.muted);
    assert.equal(toneColor("green", "anything"), TONE_COLORS.light.green);
  });
  test("one clay colour: darker means a better rank, and the top 3 share the strongest shade", () => {
    for (const theme of ["light", "dark"]) {
      const c = TONE_COLORS[theme];
      assert.equal(c.gold, "#d97757");
      assert.equal(c.green, c.gold);
      assert.equal(c.crimson, c.muted);
      assert.equal(new Set([c.gold, c.amber, c.neutral, c.crimson]).size, 4);
    }
  });
});

describe("which view the card opens in", () => {
  test("no WebGL always means flat", () => {
    assert.equal(chooseGeoView({ stored: "3d", webgl: false, reduceMotion: false, width: 1400 }), "flat");
  });
  test("a saved choice wins", () => {
    assert.equal(chooseGeoView({ stored: "flat", webgl: true, reduceMotion: false, width: 1400 }), "flat");
    assert.equal(chooseGeoView({ stored: "3d", webgl: true, reduceMotion: true, width: 400 }), "3d");
  });
  test("otherwise 3D on wide screens without a reduced-motion request", () => {
    assert.equal(chooseGeoView({ stored: null, webgl: true, reduceMotion: false, width: 1200 }), "3d");
    assert.equal(chooseGeoView({ stored: null, webgl: true, reduceMotion: true, width: 1200 }), "flat");
    assert.equal(chooseGeoView({ stored: "junk", webgl: true, reduceMotion: false, width: 500 }), "flat");
  });
});
