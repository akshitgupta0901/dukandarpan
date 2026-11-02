import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getProvider, getApiKeys, providerNames, DEFAULT_PROVIDER } from "../lib/providers/index.mjs";
import * as adapter from "../lib/providers/serpapi.mjs";
import * as legacy from "../lib/serpapi.mjs";

function fakeFetch(calls, body = { local_results: [] }) {
  return async (url) => {
    calls.push(new URL(url));
    return { ok: true, status: 200, json: async () => body };
  };
}

describe("provider registry", () => {
  test("defaults to serpapi when SEARCH_PROVIDER is unset or blank", () => {
    assert.equal(DEFAULT_PROVIDER, "serpapi");
    assert.equal(getProvider(undefined).name, "serpapi");
    assert.equal(getProvider("").name, "serpapi");
    assert.equal(getProvider("  SerpApi ").name, "serpapi");
  });

  test("an unknown provider throws and lists the available ones", () => {
    assert.throws(() => getProvider("nope"), /Unknown search provider "nope" \(available: serpapi\)/);
    assert.deepEqual(providerNames(), ["serpapi"]);
  });

  test("every provider has the full interface", () => {
    const p = getProvider("serpapi");
    assert.equal(typeof p.name, "string");
    assert.equal(typeof p.label, "string");
    for (const fn of ["searchMaps", "searchWeb", "getKeys"]) assert.equal(typeof p[fn], "function", fn);
  });

  test("getApiKeys goes through the current provider", () => {
    assert.deepEqual(getApiKeys({ SEARCH_API_KEY: "a" }), ["a"]);
    assert.throws(() => getApiKeys({ SEARCH_PROVIDER: "nope" }), /Unknown search provider/);
  });
});

describe("serpapi adapter keys", () => {
  test("SEARCH_API_KEY and the older SERPAPI_API_KEY names both work, in priority order, without duplicates", () => {
    assert.deepEqual(adapter.getApiKeys({ SEARCH_API_KEY: " a ", SEARCH_API_KEY_2: "b" }), ["a", "b"]);
    assert.deepEqual(adapter.getApiKeys({ SERPAPI_API_KEY: "a", SERPAPI_API_KEY_2: "b" }), ["a", "b"]);
    assert.deepEqual(adapter.getApiKeys({ SEARCH_API_KEY: "a", SERPAPI_API_KEY: "a" }), ["a"]);
    assert.deepEqual(adapter.getApiKeys({ SEARCH_API_KEY: "new", SERPAPI_API_KEY: "old" }), ["new", "old"]);
    assert.deepEqual(adapter.getApiKeys({}), []);
  });

  test("lib/serpapi.mjs still exports the same functions (old imports keep working)", () => {
    for (const name of ["callSerpApi", "getApiKeys", "isOutOfSearches", "resetExhaustedKeys", "EXHAUSTED_KEY_SKIP_MS"]) {
      assert.equal(legacy[name], adapter[name], name);
    }
  });
});

describe("serpapi adapter requests", () => {
  test("searchMaps sends the maps search at the given point", async () => {
    adapter.resetExhaustedKeys();
    const calls = [];
    const out = await adapter.searchMaps(
      { query: "cafe near me", lat: 12.9716, lng: 79.1587 },
      { fetchFn: fakeFetch(calls, { local_results: [{ position: 1, title: "A" }] }), env: { SEARCH_API_KEY: "k1" } }
    );
    assert.equal(calls.length, 1);
    const q = calls[0].searchParams;
    assert.equal(q.get("engine"), "google_maps");
    assert.equal(q.get("type"), "search");
    assert.equal(q.get("q"), "cafe near me");
    assert.equal(q.get("ll"), "@12.9716,79.1587,14z");
    assert.equal(q.get("api_key"), "k1");
    assert.equal(out.local_results[0].title, "A");
  });

  test("searchWeb defaults to India and English, as the app did before it was configurable", async () => {
    adapter.resetExhaustedKeys();
    const calls = [];
    await adapter.searchWeb(
      { query: "gym near vit", locationText: "Katpadi, Vellore" },
      { fetchFn: fakeFetch(calls, { organic_results: [] }), env: { SEARCH_API_KEY: "k1" } }
    );
    const q = calls[0].searchParams;
    assert.equal(q.get("engine"), "google");
    assert.equal(q.get("q"), "gym near vit");
    assert.equal(q.get("location"), "Katpadi, Vellore");
    assert.equal(q.get("gl"), "in");
    assert.equal(q.get("hl"), "en");
  });

  test("searchWeb uses the country and language it is given (country lower-cased)", async () => {
    adapter.resetExhaustedKeys();
    const calls = [];
    await adapter.searchWeb(
      { query: "cafe", locationText: "Austin, Texas", country: "US", language: "es" },
      { fetchFn: fakeFetch(calls, { organic_results: [] }), env: { SEARCH_API_KEY: "k1" } }
    );
    assert.equal(calls[0].searchParams.get("gl"), "us");
    assert.equal(calls[0].searchParams.get("hl"), "es");
  });

  test("without any key it fails before making a request", async () => {
    await assert.rejects(
      () => adapter.searchMaps({ query: "q", lat: 1, lng: 2 }, { fetchFn: async () => assert.fail("must not call"), env: {} }),
      /SEARCH_API_KEY is not set/
    );
  });
});
