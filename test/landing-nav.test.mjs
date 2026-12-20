import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LANDING_NAV, MOBILE_NAV_MAX_WIDTH, isOutsideMenu } from "../lib/landing-nav.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("every nav link points at a section id the landing components render", () => {
  const dir = path.join(ROOT, "components", "landing");
  const source = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  for (const { href, label } of LANDING_NAV) {
    assert.match(href, /^#[a-z]+$/);
    assert.ok(source.includes(`id="${href.slice(1)}"`), `no section with id="${href.slice(1)}" for "${label}"`);
  }
  assert.deepEqual(LANDING_NAV.map((l) => l.label), ["How it works", "Features", "Alerts", "Demo", "FAQ"]);
});

test("the breakpoint matches the CSS", () => {
  const css = fs.readFileSync(path.join(ROOT, "app", "landing.css"), "utf8");
  assert.ok(css.includes(`@media (max-width: ${MOBILE_NAV_MAX_WIDTH}px)`));
  assert.ok(css.includes(`@media (min-width: ${MOBILE_NAV_MAX_WIDTH + 1}px)`));
});

test("isOutsideMenu", () => {
  const inside = {};
  const onButton = {};
  const panel = { contains: (t) => t === inside };
  const button = { contains: (t) => t === onButton };
  assert.equal(isOutsideMenu({}, panel, button), true);
  assert.equal(isOutsideMenu(inside, panel, button), false);
  assert.equal(isOutsideMenu(onButton, panel, button), false);
  assert.equal(isOutsideMenu(null, panel, button), false);
  assert.equal(isOutsideMenu({}, null, null), true);
});
