import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDashboardParams, buildDashboardSearch, isHeroLink } from "../lib/dashboard-url.mjs";
import { parseTrackParams } from "../lib/track-params.mjs";

test("parseDashboardParams reads the category and business id", () => {
  assert.deepEqual(parseDashboardParams("?category=demo%20cafe&business=14"), { category: "demo cafe", businessId: 14 });
  assert.deepEqual(parseDashboardParams(new URLSearchParams("category=gym")), { category: "gym", businessId: null });
  assert.deepEqual(parseDashboardParams({ category: ["salon", "gym"], business: "3" }), { category: "salon", businessId: 3 });
  assert.deepEqual(parseDashboardParams(""), { category: null, businessId: null });
  assert.deepEqual(parseDashboardParams(null), { category: null, businessId: null });
});

test("parseDashboardParams ignores ids that are not positive whole numbers", () => {
  for (const bad of ["0", "-4", "1.5", "12abc", "1e3", " ", "99999999999999999999"]) {
    assert.equal(parseDashboardParams({ category: "cafe", business: bad }).businessId, null, bad);
  }
  assert.equal(parseDashboardParams("?category=%20%20&business=2").category, null);
});

test("a homepage-form link keeps business as a shop name, not an id", () => {
  const hero = "?business=Sharma+Sweets&query=sweet+shop+in+Rohtak";
  assert.equal(isHeroLink(hero), true);
  assert.deepEqual(parseDashboardParams(hero), { category: null, businessId: null });
  // even a numeric shop name stays a name there
  assert.equal(parseDashboardParams("?business=24&query=cafe+in+Pune").businessId, null);
  // and the Add form still reads its fields
  assert.deepEqual(parseTrackParams(hero), { business: "Sharma Sweets", query: "sweet shop in Rohtak", category: "sweet shop", location: "Rohtak" });
  assert.equal(isHeroLink("?query=%20&business=4"), false);
});

test("buildDashboardSearch writes the view and keeps other parameters", () => {
  assert.equal(buildDashboardSearch("", { category: "demo cafe", businessId: 14 }), "?category=demo+cafe&business=14");
  assert.equal(buildDashboardSearch("?range=7&category=gym&business=2", { category: "salon", businessId: 9 }), "?range=7&category=salon&business=9");
  assert.equal(buildDashboardSearch("?category=gym&business=2", { category: "gym", businessId: null }), "?category=gym");
  assert.equal(buildDashboardSearch("?category=gym&business=2", {}), "");
  // a business without a category is not a view
  assert.equal(buildDashboardSearch("", { businessId: 5 }), "");
});

test("buildDashboardSearch drops the homepage-form fields once a view is chosen", () => {
  assert.equal(buildDashboardSearch("?business=Sharma+Sweets&query=sweets+in+Rohtak", { category: "cafe", businessId: 10 }), "?category=cafe&business=10");
});

test("round trip: what is built parses back to the same view, including Hindi text", () => {
  for (const view of [
    { category: "demo cafe", businessId: 14 },
    { category: "मिठाई की दुकान", businessId: 3 },
    { category: "a&b=c?d", businessId: null },
  ]) {
    assert.deepEqual(parseDashboardParams(buildDashboardSearch("", view)), view);
  }
});
