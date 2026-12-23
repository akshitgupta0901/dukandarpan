import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The look is classic and restrained: no emoji and no text-symbol icons (arrows, stars, ticks, crosses, warning
 * signs, geometric shapes) anywhere a user could see them, Telegram and WhatsApp text included. Icons are the thin
 * SVGs in components/Icon.jsx. Plain punctuation such as — – · × ₹ … is fine.
 */
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BANNED = /[\p{Extended_Pictographic}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{25A0}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{2713}-\u{2718}]/u;
// The same characters written as JavaScript escapes, e.g. "\u{1F6A8}" or "⚠".
const ESCAPED = /\\u\{?(1F[0-9A-Fa-f]{3}|2[1-7B][0-9A-Fa-f]{2}|FE0F)\}?/;
const ALLOWED = new Set(["©", "®", "™"]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

test("no emoji or symbol icons in components, app or lib", () => {
  const files = ["components", "app", "lib"].flatMap((d) => walk(path.join(ROOT, d))).filter((f) => /\.(m?js|jsx|css)$/.test(f));
  assert.ok(files.length > 50, "found the source files");
  const hits = [];
  for (const file of files) {
    fs.readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const chars = [...line].filter((ch) => BANNED.test(ch) && !ALLOWED.has(ch));
        if (chars.length || ESCAPED.test(line)) hits.push(`${path.relative(ROOT, file)}:${i + 1}: ${line.trim().slice(0, 80)}`);
      });
  }
  assert.deepEqual(hits, []);
});
