/**
 * The numbers for the landing page's demo strip, built from the same generated demo data the
 * dashboard's Demo tab uses (lib/demo-data.mjs, lib/demo-geo-scan.mjs). Pure and deterministic: a fixed
 * end date, so the page renders the same every time and nothing here is real or live.
 */
import { generateDemoData, deriveDemoAlerts, HERO_NAME } from "./demo-data.mjs";
import { formatTelegramText } from "./alert-rule.mjs";
import { buildShareText, pickTopCompetitor } from "./share-text.mjs";
import { buildBenchmark } from "./benchmark.mjs";
import { writeTeardown } from "./teardown.mjs";
import { generateDemoGeoScan } from "./demo-geo-scan.mjs";
import { heatmapCell } from "./geo-grid-view.mjs";
import { summarizeGrid } from "./geo-grid.mjs";
import { sparklinePath, SPARK_WIDTH, SPARK_HEIGHT } from "./sparkline.mjs";

export { sparklinePath, SPARK_WIDTH, SPARK_HEIGHT };


export const LANDING_DEMO_END = "2026-11-03T00:00:00.000Z";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "17 Oct" for an ISO timestamp, read in UTC so the server and browser agree. */
export function shortDate(iso) {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/**
 * Telegram's legacy Markdown (as written by formatTelegramText) split into lines of plain and bold runs,
 * so the page can show a message the way Telegram would: `*bold*`, and a backslash before a literal character.
 * @returns {Array<Array<{ text: string, bold: boolean }>>}
 */
export function telegramSegments(markdown) {
  return String(markdown ?? "").split("\n").map((line) => {
    const runs = [];
    let bold = false;
    let text = "";
    const flush = () => {
      if (text) runs.push({ text, bold });
      text = "";
    };
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "\\" && i + 1 < line.length) {
        text += line[++i];
      } else if (ch === "*") {
        flush();
        bold = !bold;
      } else {
        text += ch;
      }
    }
    flush();
    return runs;
  });
}

/** Up or down between two checks, the same rule /api/businesses uses for the dashboard's trend column. */
export function rankTrend(previous, latest) {
  if (!previous || !latest) return { trend: null, trendChange: null };
  if (latest.found && previous.found) {
    const trend = latest.position < previous.position ? "up" : latest.position > previous.position ? "down" : "flat";
    return { trend, trendChange: trend === "flat" ? null : Math.abs(latest.position - previous.position) };
  }
  if (latest.found) return { trend: "up", trendChange: null };
  if (previous.found) return { trend: "down", trendChange: null };
  return { trend: "flat", trendChange: null };
}

/**
 * The messages for the landing page's "On your phone" section, written by the same code the real pipeline uses:
 * the demo alerts come from deriveDemoAlerts (evaluateAlert + detectOvertakes), each is worded by
 * formatTelegramText (what lib/alerts.mjs sends to Telegram), and the WhatsApp summary is buildShareText with
 * the competitor teardown as its advice, as the dashboard's "Share on WhatsApp" button builds it.
 * Shows the latest rank drop and the two latest overtakes (different competitors), oldest first.
 */
export function buildLandingAlerts(data, { heroName = HERO_NAME } = {}) {
  const own = deriveDemoAlerts(data).filter((a) => a.businessName === heroName);
  const drop = own.filter((a) => a.type === "rank_drop" || a.type === "fell_out").at(-1);
  const overtakes = [];
  for (const a of own.filter((x) => x.type === "overtaken").reverse()) {
    if (overtakes.length < 2 && !overtakes.some((o) => o.competitorName === a.competitorName)) overtakes.push(a);
  }
  const picked = [drop, ...overtakes].filter(Boolean).sort((a, b) => a.dayIndex - b.dayIndex);

  const telegram = picked.map((a) => {
    const text = formatTelegramText({
      businessName: a.businessName,
      queryText: data.query.queryText,
      category: data.query.category,
      type: a.type,
      message: a.message,
    });
    return { type: a.type, date: shortDate(a.checkedAt), competitorName: a.competitorName, text, lines: telegramSegments(text) };
  });

  const last = data.days[data.days.length - 1];
  const prev = data.days[data.days.length - 2];
  const latest = last.snapshots.find((s) => s.businessName === heroName);
  const before = prev?.snapshots.find((s) => s.businessName === heroName) ?? null;
  const listings = last.payload.local_results;
  const teardown = writeTeardown(buildBenchmark(listings, heroName), { language: "en" });
  const shareText = buildShareText({
    businessName: heroName,
    queryText: data.query.queryText,
    found: latest.found,
    position: latest.position,
    ...rankTrend(before, latest),
    topCompetitor: pickTopCompetitor(listings.filter((r) => r.title !== heroName)),
    insight: teardown?.text ?? null,
    isDemo: true,
  });

  return { telegram, whatsapp: { date: shortDate(last.checkedAt), text: shareText } };
}

export function buildLandingDemo() {
  const data = generateDemoData({ endDate: LANDING_DEMO_END });
  const ranks = data.days.map((day) => day.snapshots.find((s) => s.businessName === HERO_NAME)?.position ?? null);
  const found = ranks.filter((r) => r !== null);
  const scan = generateDemoGeoScan({
    center: { lat: data.query.lat, lng: data.query.lng },
    listings: data.days[data.days.length - 1].payload.local_results,
    heroName: HERO_NAME,
  });
  const start = ranks[0];
  const current = ranks[ranks.length - 1];
  return {
    businessName: HERO_NAME,
    queryText: data.query.queryText,
    days: ranks.length,
    ranks,
    startRank: start,
    currentRank: current,
    placesGained: start !== null && current !== null ? start - current : null,
    bestRank: found.length ? Math.min(...found) : null,
    spark: sparklinePath(ranks, { width: SPARK_WIDTH, height: SPARK_HEIGHT }),
    grid: {
      size: scan.size,
      cells: scan.points.map((p) => ({ row: p.row, col: p.col, position: p.position, found: p.found, failed: p.failed, ...heatmapCell(p) })),
      summary: summarizeGrid(scan.points),
    },
    alerts: buildLandingAlerts(data),
  };
}
