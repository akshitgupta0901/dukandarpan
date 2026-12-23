/**
 * CSV for the dashboard's downloads (pure). Fields are quoted when they hold a comma, quote, line break or
 * edge spaces, quotes are doubled (RFC 4180), lines end in CRLF, and the file starts with a byte-order mark so
 * Excel reads Hindi and other non-English names as UTF-8. A text cell that starts with = + - @ is prefixed with
 * an apostrophe, so a business name can never run as a spreadsheet formula.
 */
const BOM = "\uFEFF";

export function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * @param {Array<{ key: string, header: string }>} columns
 * @param {Array<object>} rows
 */
export function toCsv(columns, rows) {
  const lines = [columns.map((c) => csvCell(c.header)).join(",")];
  for (const row of rows ?? []) lines.push(columns.map((c) => csvCell(row?.[c.key])).join(","));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

/** "dukandarpan-brew-bloom-cafe-rank-history.csv". A name with no Latin letters or digits falls back to the id. */
export function csvFilename(businessName, id, kind) {
  const slug = String(businessName ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `dukandarpan-${slug || `business-${id}`}-${kind}.csv`;
}

/**
 * Content-Disposition for a download: a plain ASCII filename plus the RFC 5987 form, so browsers that
 * understand it keep the exact name.
 */
export function contentDisposition(filename) {
  const ascii = String(filename).replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** An ISO time as "2026-10-07 17:19:13 UTC" (a spreadsheet reads it as a date and time), or "". */
export function csvTime(value) {
  const d = new Date(value ?? NaN);
  return Number.isFinite(d.getTime()) ? `${d.toISOString().slice(0, 19).replace("T", " ")} UTC` : "";
}
