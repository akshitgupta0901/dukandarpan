/** The dashboard's sections, in page order: the sticky section nav links to each by id. */
export const DASHBOARD_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "competitors", label: "Competitors" },
  { id: "local-grid", label: "Local grid" },
  { id: "alerts", label: "Alerts" },
  { id: "add-search", label: "Add a search" },
];

/**
 * Which section the nav should highlight while scrolling: the last one whose top has passed `offset` (the bottom
 * of the sticky bars, in viewport pixels), or the first one before any has. At the bottom of the page the last
 * section wins, even when it is too short for its top to reach the bars.
 *
 * @param {{ id: string, top: number }[]} sections in page order, `top` relative to the viewport
 * @returns {string|null}
 */
export function currentSection(sections, offset, atBottom = false) {
  const list = (sections ?? []).filter((s) => s && typeof s.id === "string" && Number.isFinite(s.top));
  if (list.length === 0) return null;
  if (atBottom) return list[list.length - 1].id;
  let current = list[0].id;
  for (const s of list) {
    if (s.top <= offset) current = s.id;
  }
  return current;
}
