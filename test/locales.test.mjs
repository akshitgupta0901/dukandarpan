import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normalizeLocale, COUNTRIES, LANGUAGES, DEFAULT_COUNTRY, DEFAULT_LANGUAGE } from "../lib/locales.mjs";

describe("normalizeLocale", () => {
  test("defaults to India and English, the behavior before this was configurable", () => {
    assert.deepEqual(normalizeLocale(), { country: "in", language: "en" });
    assert.deepEqual(normalizeLocale({}), { country: "in", language: "en" });
    assert.deepEqual(normalizeLocale({ country: "", language: "  " }), { country: "in", language: "en" });
    assert.equal(DEFAULT_COUNTRY, "in");
    assert.equal(DEFAULT_LANGUAGE, "en");
  });

  test("accepts known values, ignoring case and spaces", () => {
    assert.deepEqual(normalizeLocale({ country: " US ", language: "ES" }), { country: "us", language: "es" });
  });

  test("rejects an unknown country or language with a readable message", () => {
    assert.throws(() => normalizeLocale({ country: "zz" }), /country must be one of: in, us/);
    assert.throws(() => normalizeLocale({ language: "klingon" }), /language must be one of: en, hi/);
  });

  test("the lists have no duplicates and the defaults are in them", () => {
    for (const list of [COUNTRIES, LANGUAGES]) {
      const codes = list.map((i) => i.code);
      assert.equal(new Set(codes).size, codes.length);
      for (const item of list) assert.match(item.code, /^[a-z]{2}$/);
    }
    assert.ok(COUNTRIES.some((c) => c.code === DEFAULT_COUNTRY));
    assert.ok(LANGUAGES.some((l) => l.code === DEFAULT_LANGUAGE));
  });
});
