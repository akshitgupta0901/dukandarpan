/** The landing page's section links, shared by the desktop nav, the mobile menu and the footer. */
export const LANDING_NAV = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#alerts", label: "Alerts" },
  { href: "#demo", label: "Demo" },
  { href: "#faq", label: "FAQ" },
];

/** Below this width the header swaps its links for a menu button (matches the media query in app/landing.css). */
export const MOBILE_NAV_MAX_WIDTH = 760;

/** Whether a pointer press at `target` is outside both the menu panel and its button, so the menu should close. */
export function isOutsideMenu(target, panel, button) {
  if (!target) return false;
  return !(panel?.contains(target) || button?.contains(target));
}
