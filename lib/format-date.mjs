/**
 * Dates as the dashboard shows them (pure): "7 Oct, 10:49 pm", with the year only when it isn't the current
 * year ("7 Oct 2025, 10:49 pm"), and the full date for a tooltip. Times are in the viewer's own timezone.
 * Built by hand rather than with toLocaleString so every browser shows the same, short form.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function toDate(value) {
  if (value == null || value === "") return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

function clock(d) {
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "7 Oct", or "7 Oct 2025" outside the current year. Empty string for a missing or invalid date. */
export function formatDay(value, now = new Date()) {
  const d = toDate(value);
  if (!d) return "";
  const year = d.getFullYear() === toDate(now)?.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

/** "7 Oct, 10:49 pm", or "7 Oct 2025, 10:49 pm" outside the current year. */
export function formatDayTime(value, now = new Date()) {
  const d = toDate(value);
  return d ? `${formatDay(d, now)}, ${clock(d)}` : "";
}

/** "Wednesday 7 October 2026, 10:49 pm": always with the year, for a tooltip. */
export function formatFullDate(value) {
  const d = toDate(value);
  return d ? `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}, ${clock(d)}` : "";
}
