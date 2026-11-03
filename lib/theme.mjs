/**
 * Light / dark theme choice (pure, no I/O). The visitor picks "system", "light" or "dark"; the page
 * always carries the RESOLVED theme in <html data-theme="light|dark"> (the CSS only looks at that) and
 * the choice in <html data-theme-pref="...">. THEME_INIT_SCRIPT runs in <head> before first paint so
 * there is no flash of the wrong theme; components/ThemeToggle.jsx changes it afterwards.
 */
export const THEME_STORAGE_KEY = "dukandarpan-theme";
export const THEME_PREFS = ["system", "light", "dark"];

/** Anything that is not a known choice means "system". */
export function normalizePref(value) {
  return THEME_PREFS.includes(value) ? value : "system";
}

/** The theme to show for a choice, given whether the system prefers dark. */
export function resolveTheme(pref, systemPrefersDark) {
  const p = normalizePref(pref);
  if (p === "system") return systemPrefersDark ? "dark" : "light";
  return p;
}

/**
 * The inline script for <head>. Storage can be blocked or empty, so every read is in try/catch and a
 * failure just leaves the light theme. Keep it in step with normalizePref / resolveTheme above
 * (test/theme.test.mjs runs it and checks it gives the same answers).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var p=null;try{p=localStorage.getItem(k)}catch(e){}if(p!=="light"&&p!=="dark")p="system";var d=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.setAttribute("data-theme",d?"dark":"light");r.setAttribute("data-theme-pref",p)}catch(e){}})();`;
