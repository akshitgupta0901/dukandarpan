import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Text colours on the dashboard meet WCAG AA (4.5:1 for small text) on both backgrounds, in both themes. */
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(ROOT, "app", "globals.css"), "utf8");

function tokens(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `no ${selector} block`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2].toLowerCase()]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("text tokens reach 4.5:1 on --page and --surface in light and dark", () => {
  const light = tokens(":root");
  const dark = { ...light, ...tokens(':root[data-theme="dark"]') };
  for (const [name, theme] of [["light", light], ["dark", dark]]) {
    for (const text of ["text-primary", "text-secondary", "text-muted", "trend-up", "trend-down", "critical", "clay-strong"]) {
      for (const bg of ["page", "surface"]) {
        const ratio = contrast(theme[text], theme[bg]);
        assert.ok(ratio >= 4.5, `${name}: --${text} on --${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
});
