import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { THEME_PREFS, THEME_STORAGE_KEY, THEME_INIT_SCRIPT, normalizePref, resolveTheme } from "../lib/theme.mjs";

describe("theme choice", () => {
  test("unknown values mean system", () => {
    for (const bad of [undefined, null, "", "blue", "DARK", 3]) assert.equal(normalizePref(bad), "system");
    for (const good of THEME_PREFS) assert.equal(normalizePref(good), good);
  });

  test("system follows the device, light and dark ignore it", () => {
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("system", false), "light");
    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
    assert.equal(resolveTheme("nonsense", true), "dark");
  });
});

/** Runs the inline script against a fake browser and returns what it set on <html>. */
function runScript({ stored, systemDark, storageThrows = false, matchMediaThrows = false }) {
  const attrs = {};
  const win = {
    matchMedia: (q) => {
      if (matchMediaThrows) throw new Error("no matchMedia");
      assert.equal(q, "(prefers-color-scheme: dark)");
      return { matches: systemDark };
    },
  };
  const storage = {
    getItem: (k) => {
      assert.equal(k, THEME_STORAGE_KEY);
      if (storageThrows) throw new Error("storage blocked");
      return stored ?? null;
    },
  };
  const doc = { documentElement: { setAttribute: (k, v) => (attrs[k] = v) } };
  new Function("window", "localStorage", "document", THEME_INIT_SCRIPT)(win, storage, doc);
  return attrs;
}

describe("THEME_INIT_SCRIPT", () => {
  test("gives the same answer as resolveTheme for every choice", () => {
    for (const stored of [undefined, "system", "light", "dark", "junk"]) {
      for (const systemDark of [true, false]) {
        const attrs = runScript({ stored, systemDark });
        assert.equal(attrs["data-theme"], resolveTheme(stored, systemDark), `${stored}/${systemDark}`);
        assert.equal(attrs["data-theme-pref"], normalizePref(stored));
      }
    }
  });

  test("blocked storage falls back to the system choice instead of throwing", () => {
    const attrs = runScript({ storageThrows: true, systemDark: true });
    assert.deepEqual(attrs, { "data-theme": "dark", "data-theme-pref": "system" });
  });

  test("if even matchMedia fails it does nothing and does not throw", () => {
    assert.doesNotThrow(() => runScript({ stored: "system", matchMediaThrows: true }));
  });
});
