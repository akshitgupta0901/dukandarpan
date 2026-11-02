/**
 * The geo-grid scan cooldown and how a wait is written. Pure and free of server-only imports,
 * so both lib/geo-scan.mjs (enforcement) and the Local grid card (the disabled button) can use it
 * and agree on the rule.
 */
export const GEO_SCAN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Milliseconds until a scan is allowed again; 0 when there was no earlier scan or the day is up. */
export function scanCooldownRemainingMs(lastScanAt, now = Date.now()) {
  if (!lastScanAt) return 0;
  const remaining = new Date(lastScanAt).getTime() + GEO_SCAN_COOLDOWN_MS - now;
  return remaining > 0 ? Math.min(remaining, GEO_SCAN_COOLDOWN_MS) : 0;
}

/** "5 hours", "1 hour 20 minutes" or "under a minute". Rounds up so it never promises less than the real wait. */
export function formatScanWait(ms) {
  const totalMinutes = Math.ceil(ms / 60000);
  if (totalMinutes <= 0) return "under a minute";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const h = `${hours} hour${hours === 1 ? "" : "s"}`;
  const m = `${minutes} minute${minutes === 1 ? "" : "s"}`;
  if (hours === 0) return m;
  return minutes === 0 ? h : `${h} ${m}`;
}
