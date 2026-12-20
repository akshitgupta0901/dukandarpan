import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { sparklinePath, buildLandingDemo, buildLandingAlerts, buildLandingTeardown, telegramSegments, rankTrend, shortDate, LANDING_DEMO_END } from "../lib/landing-data.mjs";
import { generateDemoData, deriveDemoAlerts, HERO_NAME } from "../lib/demo-data.mjs";
import { formatTelegramText } from "../lib/alert-rule.mjs";
import { buildShareText } from "../lib/share-text.mjs";
import { buildBenchmark } from "../lib/benchmark.mjs";
import { writeTeardown } from "../lib/teardown.mjs";
import { composeInsight } from "../lib/insight.mjs";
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

describe("telegramSegments", () => {
  test("splits lines and turns *bold* into bold runs", () => {
    assert.deepEqual(telegramSegments("🔻 *Shop*\ndropped"), [
      [{ text: "🔻 ", bold: false }, { text: "Shop", bold: true }],
      [{ text: "dropped", bold: false }],
    ]);
  });

  test("a backslash-escaped character is shown as itself, not as formatting", () => {
    assert.deepEqual(telegramSegments("*A\\*B*"), [[{ text: "A*B", bold: true }]]);
    assert.deepEqual(telegramSegments("my\\_shop"), [[{ text: "my_shop", bold: false }]]);
  });

  test("handles empty input", () => {
    assert.deepEqual(telegramSegments(""), [[]]);
    assert.deepEqual(telegramSegments(null), [[]]);
  });
});

describe("rankTrend", () => {
  test("follows the dashboard's rule", () => {
    assert.deepEqual(rankTrend({ found: true, position: 5 }, { found: true, position: 3 }), { trend: "up", trendChange: 2 });
    assert.deepEqual(rankTrend({ found: true, position: 2 }, { found: true, position: 3 }), { trend: "down", trendChange: 1 });
    assert.deepEqual(rankTrend({ found: true, position: 3 }, { found: true, position: 3 }), { trend: "flat", trendChange: null });
    assert.deepEqual(rankTrend({ found: false, position: null }, { found: true, position: 9 }), { trend: "up", trendChange: null });
    assert.deepEqual(rankTrend({ found: true, position: 9 }, { found: false, position: null }), { trend: "down", trendChange: null });
    assert.deepEqual(rankTrend(null, { found: true, position: 9 }), { trend: null, trendChange: null });
  });
});

describe("shortDate", () => {
  test("day and month in UTC", () => {
    assert.equal(shortDate("2026-10-17T00:00:00.000Z"), "17 Oct");
    assert.equal(shortDate("2026-11-03T23:59:00.000Z"), "3 Nov");
  });
});

describe("buildLandingAlerts", () => {
  const data = generateDemoData({ endDate: LANDING_DEMO_END });
  const alerts = buildLandingAlerts(data);
  const { telegram, whatsapp } = buildLandingDemo().alerts;

  test("the landing demo carries the same alerts", () => {
    assert.deepEqual(buildLandingDemo().alerts, alerts);
  });

  test("2 to 3 Telegram alerts, with a rank drop and an overtake by a named competitor, oldest first", () => {
    assert.ok(telegram.length >= 2 && telegram.length <= 3);
    assert.ok(telegram.some((a) => a.type === "rank_drop"));
    const overtakes = telegram.filter((a) => a.type === "overtaken");
    assert.ok(overtakes.length >= 1);
    for (const o of overtakes) assert.ok(o.competitorName && o.text.includes(`${o.competitorName} just outranked you`));
    assert.equal(new Set(overtakes.map((o) => o.competitorName)).size, overtakes.length);
  });

  test("each message is exactly what the real pipeline would send to Telegram for that demo alert", () => {
    const real = deriveDemoAlerts(data).filter((a) => a.businessName === HERO_NAME);
    for (const shown of telegram) {
      const source = real.find((a) => a.type === shown.type && a.competitorName === shown.competitorName && shortDate(a.checkedAt) === shown.date);
      assert.ok(source, `no demo alert behind "${shown.text}"`);
      const expected = formatTelegramText({
        businessName: HERO_NAME,
        queryText: data.query.queryText,
        category: data.query.category,
        type: source.type,
        message: source.message,
      });
      assert.equal(shown.text, expected);
      assert.deepEqual(shown.lines, telegramSegments(expected));
    }
  });

  test("the WhatsApp summary is buildShareText output for the last check, labeled as sample data", () => {
    assert.ok(whatsapp.text.startsWith(`[Sample data] ${HERO_NAME} is #`));
    assert.ok(whatsapp.text.includes("Top competitor: "));
    assert.ok(whatsapp.text.endsWith("Sent from DukanDarpan (sample data)"));
    const lastRank = buildLandingDemo().currentRank;
    assert.ok(whatsapp.text.includes(`is #${lastRank} on Google Maps`));
    assert.equal(whatsapp.date, shortDate(LANDING_DEMO_END));
    // same function, same output: a summary rebuilt with buildShareText starts the same way
    const firstLine = buildShareText({ businessName: HERO_NAME, queryText: data.query.queryText, found: true, position: lastRank, isDemo: true }).split(" on Google Maps")[0];
    assert.ok(whatsapp.text.startsWith(firstLine));
  });
});

describe("buildLandingTeardown", () => {
  const data = generateDemoData({ endDate: LANDING_DEMO_END });
  const listings = data.days[data.days.length - 1].payload.local_results;
  const { teardown } = buildLandingDemo();

  test("is what the dashboard's teardown card would show for the same stored results, in both languages", () => {
    const benchmark = buildBenchmark(listings, HERO_NAME);
    for (const language of ["en", "hinglish"]) {
      const dashboard = composeInsight({ rule: { text: "unused" }, benchmark, language });
      assert.equal(dashboard.source, "teardown");
      assert.equal(teardown[language].text, dashboard.text);
      assert.equal(teardown[language].language, language);
      assert.equal(teardown[language].sentences.join(" "), dashboard.text);
    }
  });

  test("the fix-first line is the second sentence, and differs between languages", () => {
    const en = writeTeardown(buildBenchmark(listings, HERO_NAME), { language: "en" });
    assert.equal(teardown.en.sentences[1], en.sentences[1]);
    assert.match(teardown.en.sentences[1], /fix/i);
    assert.notEqual(teardown.en.sentences[1], teardown.hinglish.sentences[1]);
    assert.equal(teardown.focus, en.focus);
  });

  test("2 to 3 chips, each quoting a number from the benchmark that the first sentence names", () => {
    const benchmark = buildBenchmark(listings, HERO_NAME);
    assert.ok(teardown.chips.length >= 2 && teardown.chips.length <= 3);
    const reviews = teardown.chips.find((c) => c.label === "Reviews");
    assert.ok(reviews);
    assert.equal(reviews.you, String(benchmark.own.reviews));
    assert.ok(reviews.top.includes(String(benchmark.averages.reviews)));
    assert.ok(teardown.en.sentences[0].includes(String(benchmark.own.reviews)));
    assert.ok(teardown.en.sentences[0].includes(String(benchmark.averages.reviews)));
    for (const c of teardown.chips) assert.ok(c.label && c.you && c.top);
  });

  test("a competitive listing still gets two chips", () => {
    const strong = listings.map((r) => (r.title === HERO_NAME ? { ...r, reviews: 5000, rating: 5 } : r));
    const t = buildLandingTeardown(strong, HERO_NAME);
    assert.ok(t.chips.length >= 2);
    assert.equal(new Set(t.chips.map((c) => c.label)).size, t.chips.length);
  });

  test("null when the business is not in the results", () => {
    assert.equal(buildLandingTeardown(listings, "No Such Shop"), null);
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
