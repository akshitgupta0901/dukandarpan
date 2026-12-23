import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DASHBOARD_SECTIONS, currentSection } from "../lib/dashboard-nav.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the nav lists the five sections, each rendered by the dashboard", () => {
  assert.deepEqual(DASHBOARD_SECTIONS.map((s) => s.label), ["Overview", "Competitors", "Local grid", "Alerts", "Add a search"]);
  const source = fs.readFileSync(path.join(ROOT, "components", "Dashboard.jsx"), "utf8");
  for (const { id } of DASHBOARD_SECTIONS) {
    assert.match(id, /^[a-z-]+$/);
    assert.ok(source.includes(`id="${id}"`), `no section with id="${id}"`);
  }
});

test("currentSection picks the last section whose top has reached the bars", () => {
  const at = (...tops) => DASHBOARD_SECTIONS.map((s, i) => ({ id: s.id, top: tops[i] }));
  assert.equal(currentSection(at(200, 900, 1600, 2200, 2800), 110), "overview"); // nothing reached yet
  assert.equal(currentSection(at(-500, 110, 700, 1300, 1900), 110), "competitors"); // exactly at the offset
  assert.equal(currentSection(at(-2000, -1400, -600, 40, 600), 110), "alerts");
  assert.equal(currentSection(at(-2000, -1400, -600, 40, 600), 110, true), "add-search"); // bottom of the page
});

test("currentSection with nothing to measure", () => {
  assert.equal(currentSection([], 100), null);
  assert.equal(currentSection(null, 100), null);
  assert.equal(currentSection([{ id: "a", top: NaN }, { id: "b", top: 400 }], 100), "b");
});
