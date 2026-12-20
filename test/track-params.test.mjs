import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { parseTrackParams, splitSearch, TRACK_FIELD_MAX } from "../lib/track-params.mjs";

describe("parseTrackParams", () => {
  test("reads and trims both fields from a query string, URLSearchParams or an object", () => {
    const expected = { business: "Sharma Sweets", query: "sweet shop in Rohtak", category: "sweet shop", location: "Rohtak" };
    assert.deepEqual(parseTrackParams("?business=++Sharma+Sweets+&query=sweet%20shop%20in%20Rohtak%20"), expected);
    assert.deepEqual(parseTrackParams(new URLSearchParams({ business: "Sharma Sweets", query: "sweet shop in Rohtak" })), expected);
    assert.deepEqual(parseTrackParams({ business: ["Sharma Sweets"], query: "sweet shop in Rohtak" }), expected);
  });

  test("collapses inner whitespace", () => {
    assert.equal(parseTrackParams({ business: "Sharma \n  Sweets", query: "x" }).business, "Sharma Sweets");
  });

  test("null unless both fields are present after trimming", () => {
    assert.equal(parseTrackParams(""), null);
    assert.equal(parseTrackParams(null), null);
    assert.equal(parseTrackParams({ business: "Sharma Sweets" }), null);
    assert.equal(parseTrackParams({ business: "   ", query: "sweet shop in Rohtak" }), null);
    assert.equal(parseTrackParams("?business=A&query=%20%20"), null);
  });

  test("caps very long values", () => {
    const long = "a".repeat(500);
    const out = parseTrackParams({ business: long, query: long });
    assert.equal(out.business.length, TRACK_FIELD_MAX);
    assert.equal(out.query.length, TRACK_FIELD_MAX);
  });
});

describe("splitSearch", () => {
  test("splits at the last in / near / at", () => {
    assert.deepEqual(splitSearch("sweet shop in Rohtak"), { category: "sweet shop", location: "Rohtak" });
    assert.deepEqual(splitSearch("Cafe near Katpadi, Vellore"), { category: "cafe", location: "Katpadi, Vellore" });
    assert.deepEqual(splitSearch("bakery in sector 14 in Gurgaon"), { category: "bakery in sector 14", location: "Gurgaon" });
    assert.deepEqual(splitSearch("salon at MG Road"), { category: "salon", location: "MG Road" });
  });

  test("no guess when there is no clear place", () => {
    assert.deepEqual(splitSearch("cafe near me"), { category: "", location: "" });
    assert.deepEqual(splitSearch("sweet shop"), { category: "", location: "" });
    assert.deepEqual(splitSearch("in Rohtak"), { category: "", location: "" });
    assert.deepEqual(splitSearch(""), { category: "", location: "" });
  });
});
