/**
 * The Overview's summary tiles (pure, no I/O): current map rank, change over 7 days, best rank in the last 30 days,
 * alerts in the last 7 days, and last checked with the next daily check. Everything comes from data the dashboard
 * already loads: the business row (/api/businesses), its history (/api/businesses/:id/history) and the alerts list
 * (/api/alerts, newest first, at most `alertsLimit` rows). When there isn't enough data a value is null and
 * `reason` says why, so nothing is ever made up.
 *
 * The 7- and 30-day windows count back from the business's latest check, not from today, so they match its chart
 * even when the data is old (the demo). The alerts window counts back from now: it is about what fired recently.
 */
import { MAPS_RESULTS_LIMIT } from "./rank-limit.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
// Daily checks drift by seconds or minutes; a check this close to "7 days before" still counts as a week back.
const WINDOW_SLACK_MS = 2 * 60 * 60 * 1000;

const time = (value) => {
  const t = new Date(value ?? NaN).getTime();
  return Number.isFinite(t) ? t : null;
};
const isRank = (p) => Number.isInteger(p) && p >= 1 && p <= MAPS_RESULTS_LIMIT;

/** History points with a valid time, oldest first. A position outside 1-20 counts as "not in the top 20". */
function cleanHistory(history) {
  return (Array.isArray(history) ? history : [])
    .map((p) => ({ at: time(p?.checkedAt), position: isRank(p?.position) ? p.position : null }))
    .filter((p) => p.at !== null)
    .sort((a, b) => a.at - b.at);
}

/** @returns {{ found: boolean|null, position: number|null }} the latest map rank from the business row. */
export function currentRank(business) {
  const found = business?.found ?? null;
  return { found, position: found === true && isRank(business.position) ? business.position : null };
}

/**
 * Change between the latest check and the last check at least 7 days before it.
 * @returns {{ delta: number|null, kind: "better"|"worse"|"same"|"entered"|"left"|"still-out"|null, from: number|null, to: number|null, reason: string|null }}
 *   delta > 0 means the rank improved (the number went down).
 */
export function changeOverDays(history, days = 7) {
  const points = cleanHistory(history);
  const empty = (reason) => ({ delta: null, kind: null, from: null, to: null, reason });
  if (points.length === 0) return empty("No checks yet");
  const latest = points[points.length - 1];
  const cutoff = latest.at - days * DAY_MS + WINDOW_SLACK_MS;
  const base = [...points].reverse().find((p) => p.at <= cutoff);
  if (!base) return empty(`Needs ${days} days of checks`);
  const { position: from } = base;
  const { position: to } = latest;
  if (from === null && to === null) return { delta: null, kind: "still-out", from, to, reason: null };
  if (from === null) return { delta: null, kind: "entered", from, to, reason: null };
  if (to === null) return { delta: null, kind: "left", from, to, reason: null };
  const delta = from - to;
  return { delta, kind: delta > 0 ? "better" : delta < 0 ? "worse" : "same", from, to, reason: null };
}

/**
 * The best (lowest) map rank in the `days` up to the latest check, and when it was last reached.
 * @returns {{ position: number|null, at: number|null, windowEnd: number|null, reason: string|null }}
 */
export function bestRank(history, days = 30) {
  const points = cleanHistory(history);
  if (points.length === 0) return { position: null, at: null, windowEnd: null, reason: "No checks yet" };
  const end = points[points.length - 1].at;
  const ranked = points.filter((p) => p.at >= end - days * DAY_MS - WINDOW_SLACK_MS && p.position !== null);
  if (ranked.length === 0) return { position: null, at: null, windowEnd: end, reason: `Not in the top ${MAPS_RESULTS_LIMIT} in these ${days} days` };
  const position = Math.min(...ranked.map((p) => p.position));
  const at = Math.max(...ranked.filter((p) => p.position === position).map((p) => p.at));
  return { position, at, windowEnd: end, reason: null };
}

/**
 * Alerts for this business in the last `days`. The list holds only the newest `limit` alerts across every
 * business, so when it is full and doesn't reach back to the start of the window the count is a lower bound
 * (`atLeast`), and a zero there is unknown (null). `status` is the list's own state: while it is still loading,
 * or when it failed to load, an empty list says nothing, so the count is unknown too.
 * @returns {{ count: number|null, atLeast: boolean, reason: string|null }}
 */
export function recentAlerts(alerts, businessId, { days = 7, limit = 20, now = Date.now(), status = "ready" } = {}) {
  if (status === "loading") return { count: null, atLeast: false, reason: "Alerts are still loading" };
  if (status === "error") return { count: null, atLeast: false, reason: "Alerts didn't load" };
  const list = Array.isArray(alerts) ? alerts : [];
  const start = now - days * DAY_MS;
  const count = list.filter((a) => a?.businessId === businessId && (time(a.createdAt) ?? -Infinity) >= start).length;
  const times = list.map((a) => time(a?.createdAt)).filter((t) => t !== null);
  const complete = list.length < limit || (times.length > 0 && Math.min(...times) <= start);
  if (complete) return { count, atLeast: false, reason: null };
  if (count > 0) return { count, atLeast: true, reason: null };
  return { count: null, atLeast: false, reason: `Not in the latest ${limit} alerts` };
}

/**
 * The hour and minute (UTC) of a once-a-day cron schedule such as "0 3 * * *", or null for anything else
 * (ranges, lists, steps, a day-of-month or weekday), which the next-run sum below can't handle.
 */
export function parseDailyCron(schedule) {
  const m = /^\s*(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*\s*$/.exec(String(schedule ?? ""));
  if (!m) return null;
  const minute = Number(m[1]);
  const hour = Number(m[2]);
  return minute <= 59 && hour <= 23 ? { minute, hour } : null;
}

/** The next time a daily cron (UTC, as Vercel runs it) fires after `now`, as epoch ms, or null. */
export function nextDailyRun(schedule, now = Date.now()) {
  const cron = parseDailyCron(schedule);
  if (!cron) return null;
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), cron.hour, cron.minute);
  if (next <= now) next += DAY_MS;
  return next;
}

/** The daily cron path's schedule from a parsed vercel.json, or null. */
export function cronScheduleFrom(vercelConfig, path = "/api/cron") {
  const crons = Array.isArray(vercelConfig?.crons) ? vercelConfig.crons : [];
  return crons.find((c) => c?.path === path)?.schedule ?? null;
}

/** All five tiles' data for one business. */
export function overviewStats({ business, history, alerts, alertsLimit = 20, alertsStatus = "ready", cronSchedule = null, now = Date.now() }) {
  const isDemo = Boolean(business?.isDemo);
  return {
    rank: currentRank(business),
    change: changeOverDays(history, 7),
    best: bestRank(history, 30),
    alerts: recentAlerts(alerts, business?.id, { days: 7, limit: alertsLimit, now, status: alertsStatus }),
    lastChecked: {
      at: time(business?.checkedAt),
      // Demo searches are never checked, so no "next check" is promised for them.
      nextAt: isDemo ? null : nextDailyRun(cronSchedule, now),
      isDemo,
    },
  };
}
