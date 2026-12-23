import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { rankBadge, mapRankBadge, organicRankBadge, TONES, TONE_BAND } from "../lib/rank-badge.mjs";

describe("rankBadge: the tone for each rank", () => {
  test("#1 is gold with a trophy", () => {
    assert.deepEqual(rankBadge({ position: 1 }), { tone: "gold", band: "top", label: "#1", value: 1, top3: true });
  });

  test("#2 and #3 are green with a trophy", () => {
    for (const p of [2, 3]) assert.deepEqual(rankBadge({ position: p }), { tone: "green", band: "top", label: `#${p}`, value: p, top3: true });
  });

  test("#4 to #10 are amber, with no icon", () => {
    for (const p of [4, 5, 7, 10]) assert.deepEqual(rankBadge({ position: p }), { tone: "amber", band: "mid", label: `#${p}`, value: p, top3: false });
  });

  test("#11 to #20 are neutral, with no icon", () => {
    for (const p of [11, 15, 20]) assert.deepEqual(rankBadge({ position: p }), { tone: "neutral", band: "low", label: `#${p}`, value: p, top3: false });
  });

  test("the boundaries: 3|4, 10|11, 20|21", () => {
    assert.equal(rankBadge({ position: 3 }).tone, "green");
    assert.equal(rankBadge({ position: 4 }).tone, "amber");
    assert.equal(rankBadge({ position: 10 }).tone, "amber");
    assert.equal(rankBadge({ position: 11 }).tone, "neutral");
    assert.equal(rankBadge({ position: 20 }).tone, "neutral");
    assert.equal(rankBadge({ position: 21 }).tone, "crimson");
  });
});

describe("rankBadge: not ranking", () => {
  test("on the map: crimson with a warning icon and 'Not in top 20'", () => {
    assert.deepEqual(rankBadge({ position: null }), { tone: "crimson", band: "none", label: "Not in top 20", value: null, top3: false });
    assert.deepEqual(rankBadge({}), { tone: "crimson", band: "none", label: "Not in top 20", value: null, top3: false });
  });

  test("in regular results: 'Not ranking organically'", () => {
    assert.deepEqual(rankBadge({ position: null, kind: "organic" }), { tone: "crimson", band: "none", label: "Not ranking organically", value: null, top3: false });
  });

  test("invalid ranks count as not ranking, never as a made-up number", () => {
    for (const bad of [0, -3, 2.5, NaN, Infinity, "3", undefined, null, 99]) {
      assert.equal(rankBadge({ position: bad }).tone, "crimson", String(bad));
      assert.match(rankBadge({ position: bad }).label, /^Not in top 20$/);
    }
  });
});

describe("rankBadge: never checked", () => {
  test("is muted and claims nothing", () => {
    assert.deepEqual(rankBadge({ checked: false }), { tone: "muted", band: "none", label: "Waiting for the first check", value: null, top3: false });
    assert.deepEqual(rankBadge({ checked: false, position: 3 }), { tone: "muted", band: "none", label: "Waiting for the first check", value: null, top3: false });
  });
});

describe("colour is never the only signal", () => {
  test("every badge has a non-empty text label, and the tone is one of the known tones", () => {
    const inputs = [{}, { position: 1 }, { position: 2 }, { position: 5 }, { position: 12 }, { position: 25 }, { checked: false }, { kind: "organic" }, { position: 4, kind: "organic" }];
    for (const input of inputs) {
      const b = rankBadge(input);
      assert.ok(typeof b.label === "string" && b.label.trim().length > 0);
      assert.ok(TONES.includes(b.tone));
    }
  });

  test("no icons or emoji: the label alone carries the meaning", () => {
    for (let p = 0; p <= 25; p++) {
      const b = rankBadge({ position: p });
      assert.equal("icon" in b, false);
      assert.match(b.label, /^(#\d{1,2}|Not in top 20)$/);
    }
  });

  test("top 3 is marked by a flag, and the band always matches the tone", () => {
    for (let p = 0; p <= 25; p++) {
      const b = rankBadge({ position: p });
      assert.equal(b.top3, p >= 1 && p <= 3);
      assert.equal(b.band, TONE_BAND[b.tone]);
      assert.equal(b.value, p >= 1 && p <= 20 ? p : null);
    }
    assert.deepEqual(Object.keys(TONE_BAND).sort(), [...TONES].sort());
  });
});

describe("mapRankBadge / organicRankBadge", () => {
  test("map: found, not found and never checked", () => {
    assert.equal(mapRankBadge({ found: true, position: 3 }).label, "#3");
    assert.equal(mapRankBadge({ found: true, position: 3 }).tone, "green");
    assert.equal(mapRankBadge({ found: false, position: null }).label, "Not in top 20");
    assert.equal(mapRankBadge({ found: null, position: null }).label, "Waiting for the first check"); // never "not found"
    assert.equal(mapRankBadge({ found: undefined }).tone, "muted");
  });

  test("a found=false business is crimson even if a stale position is passed along", () => {
    assert.equal(mapRankBadge({ found: false, position: 2 }).tone, "crimson");
  });

  test("organic: ranked, not ranking, and never looked up", () => {
    assert.deepEqual(organicRankBadge({ checked: true, position: 3 }), { tone: "green", band: "top", label: "#3", value: 3, top3: true });
    assert.equal(organicRankBadge({ checked: true, position: null }).label, "Not ranking organically");
    assert.equal(organicRankBadge({ checked: false, position: null }).label, "Not checked yet");
    assert.equal(organicRankBadge({ checked: false, position: 4 }).tone, "muted");
    assert.equal(organicRankBadge({}).tone, "muted");
  });
});
