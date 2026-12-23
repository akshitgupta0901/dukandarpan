import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  encodeCursor,
  decodeCursor,
  parseAlertsParams,
  buildPage,
  groupByDay,
  formatTime,
  feedResetKey,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  FIRST_PAGE,
  MORE_PAGE,
} from "../lib/alerts-feed.mjs";
import { loadAlertsPage, countAlerts } from "../lib/alerts-data.mjs";

/**
 * A stand-in for the database that applies the query's own conditions to rows in memory. The values arrive in
 * the order the statement uses them: businessId x2, category x2, since x2, cursor time x2, cursor id, limit.
 * Times are compared as fixed-width microsecond strings, the way Postgres keeps them.
 */
function memorySql(rows) {
  const calls = [];
  const sql = (strings, ...values) => {
    const text = strings.join("?");
    calls.push({ text, values });
    const [businessId, , category, , since, , cursorAt, , cursorId] = values;
    const match = rows.filter(
      (r) =>
        (businessId === null || r.businessId === businessId) &&
        (category === null || r.category === category) &&
        (since === null || r.cursorAt >= micro(since))
    );
    if (/count\(\*\)/.test(text)) return Promise.resolve([{ count: match.length }]);
    const limit = values[values.length - 1];
    const page = match
      .filter((r) => cursorAt === null || r.cursorAt < micro(cursorAt) || (r.cursorAt === micro(cursorAt) && r.id < cursorId))
      .sort((a, b) => (a.cursorAt === b.cursorAt ? b.id - a.id : a.cursorAt < b.cursorAt ? 1 : -1))
      .slice(0, limit);
    return Promise.resolve(page.map((r) => ({ ...r })));
  };
  return { sql, calls };
}
/** "2026-12-23T03:39:01.14Z" -> "2026-12-23T03:39:01.140000Z" */
function micro(iso) {
  const m = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d+))?Z$/.exec(iso);
  return `${m[1]}.${(m[2] ?? "").padEnd(6, "0")}Z`;
}

// 40 alerts: three businesses, two categories, several written in the very same microsecond, and two that differ
// only below the millisecond (rounding those to milliseconds would skip one).
const ROWS = [];
let id = 1;
for (let i = 0; i < 30; i++) {
  const at = `2026-12-${String(1 + Math.floor(i / 3)).padStart(2, "0")}T03:39:01.140000Z`; // three per instant
  ROWS.push({ id: id++, businessId: [7, 8, 10][i % 3], category: i % 3 === 2 ? "cafe" : "gym", cursorAt: at, createdAt: at.replace(/(\.\d{3})\d{3}Z$/, "$1Z") });
}
for (let i = 0; i < 10; i++) {
  const at = `2026-12-20T03:39:01.140${String(500 - i * 7).padStart(3, "0")}Z`;
  ROWS.push({ id: id++, businessId: 7, category: "gym", cursorAt: at, createdAt: "2026-12-20T03:39:01.140Z" });
}

async function readAll(filters, firstLimit, nextLimit) {
  const { sql } = memorySql(ROWS);
  const seen = [];
  let page = await loadAlertsPage({ ...filters, limit: firstLimit }, { sql });
  seen.push(...page.alerts.map((a) => a.id));
  while (page.hasMore) {
    page = await loadAlertsPage({ ...filters, limit: nextLimit, cursor: decodeCursor(page.nextCursor) }, { sql });
    seen.push(...page.alerts.map((a) => a.id));
  }
  return seen;
}

describe("paging", () => {
  test("no alert is repeated or skipped, even with equal timestamps and sub-millisecond differences", async () => {
    for (const filters of [{}, { businessId: 7 }, { category: "gym" }, { category: "cafe" }]) {
      const expected = ROWS.filter((r) => (filters.businessId ? r.businessId === filters.businessId : true) && (filters.category ? r.category === filters.category : true))
        .sort((a, b) => (a.cursorAt === b.cursorAt ? b.id - a.id : a.cursorAt < b.cursorAt ? 1 : -1))
        .map((r) => r.id);
      const seen = await readAll(filters, FIRST_PAGE, MORE_PAGE);
      assert.deepEqual(seen, expected, JSON.stringify(filters));
      assert.equal(new Set(seen).size, seen.length);
    }
    assert.deepEqual(await readAll({}, 1, 1), await readAll({}, FIRST_PAGE, MORE_PAGE), "page size doesn't matter");
  });

  test("the cursor keeps the database's microseconds, not a rounded JavaScript time", () => {
    assert.equal(encodeCursor({ id: 9, cursorAt: "2026-12-20T03:39:01.140493Z", createdAt: "2026-12-20T03:39:01.140Z" }), "2026-12-20T03:39:01.140493Z_9");
    assert.equal(encodeCursor({ id: 9, createdAt: "2026-12-20T03:39:01.140Z" }), "2026-12-20T03:39:01.140Z_9");
    assert.equal(encodeCursor(null), null);
  });

  test("buildPage: the extra row only says there is more, and cursorAt is not sent", () => {
    const rows = [{ id: 3, cursorAt: "2026-12-03T00:00:00.000001Z", createdAt: "x" }, { id: 2, cursorAt: "2026-12-02T00:00:00.000000Z", createdAt: "x" }];
    assert.deepEqual(buildPage(rows, 1), { alerts: [{ id: 3, createdAt: "x" }], hasMore: true, nextCursor: "2026-12-03T00:00:00.000001Z_3" });
    assert.deepEqual(buildPage(rows, 2), { alerts: [{ id: 3, createdAt: "x" }, { id: 2, createdAt: "x" }], hasMore: false, nextCursor: null });
  });

  test("reads stored data only, in one statement asking for one extra row", async () => {
    const { sql, calls } = memorySql(ROWS);
    await loadAlertsPage({ limit: 5 }, { sql });
    assert.equal(calls.length, 1);
    assert.match(calls[0].text, /^\s*SELECT/);
    assert.equal(calls[0].values.at(-1), 6);
    assert.match(calls[0].text, /ORDER BY a\.created_at DESC, a\.id DESC/);
  });
});

describe("the overview tile's count", () => {
  test("counts on the server, so a business whose alerts are older than the newest 20 overall is still right", async () => {
    // business 10 has alerts in Dec 1-10 only; the newest 20 overall are mostly business 7 and 8
    const { sql } = memorySql(ROWS);
    const newest20 = (await loadAlertsPage({ limit: 20 }, { sql })).alerts;
    const since = "2026-12-03T00:00:00Z";
    const inList = newest20.filter((a) => a.businessId === 10 && a.createdAt >= since).length;
    const counted = await countAlerts({ businessId: 10, since }, { sql });
    assert.equal(counted, ROWS.filter((r) => r.businessId === 10 && r.cursorAt >= "2026-12-03").length);
    assert.ok(counted > inList, `server count ${counted} vs ${inList} in the newest 20`);
  });
});

describe("parseAlertsParams", () => {
  test("the old limit behaviour is unchanged", () => {
    assert.equal(parseAlertsParams("").limit, DEFAULT_LIMIT);
    assert.equal(parseAlertsParams("limit=5").limit, 5);
    assert.equal(parseAlertsParams("limit=500").limit, MAX_LIMIT);
    assert.equal(parseAlertsParams("limit=abc").limit, DEFAULT_LIMIT);
    assert.equal(parseAlertsParams("limit=0").limit, DEFAULT_LIMIT);
  });

  test("filters, cursor, since and count", () => {
    const p = parseAlertsParams("businessId=14&category=demo%20cafe&before=2026-12-20T03:39:01.140493Z_9&since=2026-12-16T00:00:00Z&count=1");
    assert.deepEqual(p, { ok: true, limit: DEFAULT_LIMIT, businessId: 14, category: "demo cafe", cursor: { at: "2026-12-20T03:39:01.140493Z", id: 9 }, since: "2026-12-16T00:00:00.000Z", countOnly: true });
  });

  test("bad values are refused, never widened to everything", () => {
    for (const bad of ["businessId=abc", "businessId=0", "businessId=1e3", "businessId=99999999999", "businessId=2147483648", "category=%20", "before=yesterday", "before=2026-12-20_x", "before=2026-12-20T00:00:00Z_2147483648", "since=soon"]) {
      assert.equal(parseAlertsParams(bad).ok, false, bad);
    }
  });
});

test("the list starts again on a new filter, business or category, under every filter", () => {
  const base = feedResetKey("all", 7, "gym");
  assert.notEqual(feedResetKey("category", 7, "gym"), base);
  assert.notEqual(feedResetKey("all", 8, "gym"), base, "All: another business");
  assert.notEqual(feedResetKey("all", 7, "cafe"), base, "All: another category");
  assert.notEqual(feedResetKey("category", 8, "gym"), feedResetKey("category", 7, "gym"), "This category: another business");
  assert.equal(feedResetKey("all", 7, "gym"), base);
  assert.equal(feedResetKey("business", null, undefined), feedResetKey("business", undefined, null));
  assert.equal(parseAlertsParams("businessId=2147483647").businessId, 2147483647);
});

describe("day headings", () => {
  const now = new Date(2026, 11, 23, 15, 0).getTime();
  const at = (d, h) => ({ createdAt: new Date(2026, 11, d, h, 9).toISOString() });

  test("Today, Yesterday, then dates, in the order given", () => {
    const groups = groupByDay([at(23, 9), at(23, 3), at(22, 21), at(21, 9), at(21, 8), at(1, 9)], now);
    assert.deepEqual(groups.map((g) => [g.label, g.alerts.length]), [["Today", 2], ["Yesterday", 1], ["21 Dec", 2], ["1 Dec", 1]]);
  });

  test("the time in each row", () => {
    assert.equal(formatTime(new Date(2026, 11, 23, 9, 9)), "9:09 am");
    assert.equal(formatTime(new Date(2026, 11, 23, 21, 30)), "9:30 pm");
    assert.equal(formatTime("nope"), "");
  });
});
