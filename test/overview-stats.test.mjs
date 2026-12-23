import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  currentRank,
  changeOverDays,
  bestRank,
  recentAlerts,
  parseDailyCron,
  nextDailyRun,
  cronScheduleFrom,
  overviewStats,
} from "../lib/overview-stats.mjs";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 9, 1, 3, 0); // 1 Oct 2026, 03:00 UTC
const at = (day) => new Date(T0 + day * DAY).toISOString();
/** One check a day from day 0, positions as given (null = not in the top 20). */
const daily = (positions) => positions.map((position, day) => ({ checkedAt: at(day), position }));

describe("currentRank", () => {
  test("found, not in top 20, and never checked stay distinct", () => {
    assert.deepEqual(currentRank({ found: true, position: 4 }), { found: true, position: 4 });
    assert.deepEqual(currentRank({ found: false, position: null }), { found: false, position: null });
    assert.deepEqual(currentRank({ found: null, position: null }), { found: null, position: null });
    assert.deepEqual(currentRank(undefined), { found: null, position: null });
  });
});

describe("changeOverDays", () => {
  test("no history and a single check: not enough data, with a reason", () => {
    assert.deepEqual(changeOverDays([]), { delta: null, kind: null, from: null, to: null, reason: "No checks yet" });
    assert.equal(changeOverDays([{ checkedAt: at(0), position: 5 }]).reason, "Needs 7 days of checks");
    assert.equal(changeOverDays(daily([9, 8, 7, 6, 5, 4, 3])).reason, "Needs 7 days of checks"); // 6 days apart
  });

  test("compares the latest check with the last one at least 7 days before it", () => {
    assert.deepEqual(changeOverDays(daily([9, 8, 7, 6, 5, 4, 3, 2])), { delta: 7, kind: "better", from: 9, to: 2, reason: null });
    assert.deepEqual(changeOverDays(daily([12, 11, 3, 3, 3, 3, 3, 3, 3, 6])), { delta: -3, kind: "worse", from: 3, to: 6, reason: null });
    assert.equal(changeOverDays(daily([4, 1, 1, 1, 1, 1, 1, 4])).kind, "same");
  });

  test("a check a few minutes short of a week back is the baseline", () => {
    const h = [{ checkedAt: at(0), position: 9 }, { checkedAt: at(1), position: 8 }, { checkedAt: new Date(T0 + 7 * DAY - 5 * 60 * 1000).toISOString(), position: 4 }];
    assert.deepEqual(changeOverDays(h), { delta: 5, kind: "better", from: 9, to: 4, reason: null });
  });

  test("moves into and out of the top 20 have no count", () => {
    assert.equal(changeOverDays(daily([null, 5, 5, 5, 5, 5, 5, 5])).kind, "entered");
    assert.equal(changeOverDays(daily([5, 5, 5, 5, 5, 5, 5, null])).kind, "left");
    assert.equal(changeOverDays(daily([null, 5, 5, 5, 5, 5, 5, null])).kind, "still-out");
    assert.equal(changeOverDays(daily([5, 5, 5, 5, 5, 5, 5, 25])).kind, "left"); // past 20 reads as out
  });

  test("history order and bad rows don't matter", () => {
    const h = daily([9, 8, 7, 6, 5, 4, 3, 2]).reverse();
    h.push({ checkedAt: "not a date", position: 1 });
    assert.equal(changeOverDays(h).delta, 7);
  });
});

describe("bestRank", () => {
  test("no history", () => {
    assert.deepEqual(bestRank([]), { position: null, at: null, windowEnd: null, reason: "No checks yet" });
  });

  test("one check", () => {
    assert.deepEqual(bestRank([{ checkedAt: at(0), position: 6 }]), { position: 6, at: T0, windowEnd: T0, reason: null });
  });

  test("the lowest rank in the 30 days up to the latest check, most recent when tied", () => {
    const h = daily([1, ...Array(10).fill(8), 3, 5, 3, 7]); // the #1 on day 0 is 14 days back: inside
    assert.equal(bestRank(h).position, 1);
    const old = [{ checkedAt: at(0), position: 1 }, ...daily(Array(40).fill(9)).slice(1), { checkedAt: at(40), position: 4 }, { checkedAt: at(41), position: 4 }, { checkedAt: at(42), position: 6 }];
    assert.deepEqual(bestRank(old), { position: 4, at: T0 + 41 * DAY, windowEnd: T0 + 42 * DAY, reason: null });
  });

  test("never in the top 20 in the window", () => {
    assert.deepEqual(bestRank(daily([null, null, null])), { position: null, at: null, windowEnd: T0 + 2 * DAY, reason: "Not in the top 20 in these 30 days" });
  });
});

describe("recentAlerts", () => {
  const now = T0 + 10 * DAY;
  const alert = (businessId, day) => ({ businessId, createdAt: at(day) });

  test("counts this business's alerts in the last 7 days when the list covers them", () => {
    const list = [alert(1, 9), alert(2, 9), alert(1, 5), alert(1, 2)]; // day 2 is 8 days ago
    assert.deepEqual(recentAlerts(list, 1, { now, limit: 20 }), { count: 2, atLeast: false, reason: null });
    assert.deepEqual(recentAlerts([], 1, { now }), { count: 0, atLeast: false, reason: null });
  });

  test("a full list that reaches back past the window is complete", () => {
    const list = [alert(1, 9), alert(2, 8), alert(2, 1)];
    assert.deepEqual(recentAlerts(list, 1, { now, limit: 3 }), { count: 1, atLeast: false, reason: null });
  });

  test("a list that is still loading or failed to load is unknown, never zero", () => {
    assert.deepEqual(recentAlerts([], 1, { now, status: "loading" }), { count: null, atLeast: false, reason: "Alerts are still loading" });
    assert.deepEqual(recentAlerts([], 1, { now, status: "error" }), { count: null, atLeast: false, reason: "Alerts didn't load" });
    assert.equal(overviewStats({ business: { id: 1 }, history: [], alerts: [], alertsStatus: "error", now }).alerts.count, null);
  });

  test("a full list that stops inside the window: a lower bound, or unknown when zero", () => {
    const list = [alert(1, 9), alert(2, 9), alert(2, 8)];
    assert.deepEqual(recentAlerts(list, 1, { now, limit: 3 }), { count: 1, atLeast: true, reason: null });
    assert.deepEqual(recentAlerts(list, 7, { now, limit: 3 }), { count: null, atLeast: false, reason: "Not in the latest 3 alerts" });
  });
});

describe("the daily check schedule", () => {
  test("parses a once-a-day cron and nothing else", () => {
    assert.deepEqual(parseDailyCron("0 3 * * *"), { minute: 0, hour: 3 });
    assert.deepEqual(parseDailyCron(" 30 22 * * * "), { minute: 30, hour: 22 });
    for (const bad of ["*/5 * * * *", "0 3 * * 1", "0 3,15 * * *", "0 24 * * *", "60 3 * * *", "", null, undefined]) {
      assert.equal(parseDailyCron(bad), null, String(bad));
    }
  });

  test("the next run is later today or tomorrow, in UTC", () => {
    const morning = Date.UTC(2026, 11, 23, 1, 0);
    assert.equal(nextDailyRun("0 3 * * *", morning), Date.UTC(2026, 11, 23, 3, 0));
    assert.equal(nextDailyRun("0 3 * * *", Date.UTC(2026, 11, 23, 3, 0)), Date.UTC(2026, 11, 24, 3, 0)); // exactly now: next one
    assert.equal(nextDailyRun("0 3 * * *", Date.UTC(2026, 11, 31, 9, 0)), Date.UTC(2027, 0, 1, 3, 0));
    assert.equal(nextDailyRun("bad", morning), null);
  });

  test("reads the /api/cron schedule from vercel.json", () => {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
    const config = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
    assert.ok(parseDailyCron(cronScheduleFrom(config)), "vercel.json has a daily /api/cron schedule");
    assert.equal(cronScheduleFrom({ crons: [{ path: "/other", schedule: "0 1 * * *" }] }), null);
    assert.equal(cronScheduleFrom(null), null);
  });
});

describe("overviewStats", () => {
  const now = T0 + 10 * DAY;

  test("a demo business gets no next-check promise", () => {
    const s = overviewStats({ business: { id: 1, isDemo: true, found: true, position: 3, checkedAt: at(9) }, history: [], alerts: [], cronSchedule: "0 3 * * *", now });
    assert.equal(s.lastChecked.nextAt, null);
    assert.equal(s.lastChecked.isDemo, true);
  });

  test("a never-checked business: every tile explains itself", () => {
    const s = overviewStats({ business: { id: 2, isDemo: false, found: null, position: null, checkedAt: null }, history: [], alerts: [], cronSchedule: "0 3 * * *", now });
    assert.deepEqual(s.rank, { found: null, position: null });
    assert.equal(s.change.reason, "No checks yet");
    assert.equal(s.best.reason, "No checks yet");
    assert.equal(s.lastChecked.at, null);
    assert.equal(s.lastChecked.nextAt, Date.UTC(2026, 9, 12, 3, 0)); // now is 11 Oct 03:00 UTC, so the next run is the 12th
  });

  test("matches the chart for a demo-like 30-day history", () => {
    const positions = [12, 11, 10, 12, 11, 10, 9, 9, 11, 9, 9, 9, 13, 11, 9, 8, 7, 8, 7, 7, 6, 4, 6, 4, 5, 5, 3, 5, 2, 3];
    const s = overviewStats({ business: { id: 14, isDemo: true, found: true, position: 3, checkedAt: at(29) }, history: daily(positions), alerts: [], now: T0 + 90 * DAY });
    assert.deepEqual(s.change, { delta: 3, kind: "better", from: 6, to: 3, reason: null }); // day 22 (#6) to day 29 (#3)
    assert.equal(s.best.position, 2);
  });
});
