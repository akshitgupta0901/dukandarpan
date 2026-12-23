import { test } from "node:test";
import assert from "node:assert/strict";
import { RANGES, DEFAULT_RANGE, parseRange, withRange, filterHistory } from "../lib/chart-range.mjs";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 8, 8, 17, 0);
const history = Array.from({ length: 120 }, (_, i) => ({ checkedAt: new Date(T0 + i * DAY).toISOString(), position: (i % 20) + 1 }));

test("the four ranges, 30 days by default", () => {
  assert.deepEqual(RANGES.map((r) => r.label), ["7 days", "30 days", "90 days", "All"]);
  assert.equal(DEFAULT_RANGE, "30");
  assert.equal(parseRange("7"), "7");
  assert.equal(parseRange(" ALL "), "all");
  for (const bad of [null, "", "14", "-1", "30d"]) assert.equal(parseRange(bad), "30");
});

test("withRange keeps the other parameters and leaves the default out", () => {
  assert.equal(withRange("?category=cafe&business=14", "7"), "?category=cafe&business=14&range=7");
  assert.equal(withRange("?category=cafe&range=7", "30"), "?category=cafe");
  assert.equal(withRange("", "all"), "?range=all");
  assert.equal(withRange("?range=90", "nonsense"), "");
});

test("filterHistory counts back from the latest check", () => {
  assert.equal(filterHistory(history, "7").length, 8); // the latest day and the 7 before it
  assert.equal(filterHistory(history, "30").length, 31);
  assert.equal(filterHistory(history, "90").length, 91);
  assert.equal(filterHistory(history, "all").length, 120);
  assert.equal(filterHistory(history, "7")[0].checkedAt, history[112].checkedAt);
});

test("a check a few minutes short of a week back still counts", () => {
  const drift = [{ checkedAt: new Date(T0 + 30 * 1000).toISOString() }, { checkedAt: new Date(T0 + 7 * DAY + 90 * 1000).toISOString() }];
  assert.equal(filterHistory(drift, "7").length, 2);
  const tooOld = [{ checkedAt: new Date(T0).toISOString() }, { checkedAt: new Date(T0 + 7 * DAY + 3 * 60 * 60 * 1000).toISOString() }];
  assert.equal(filterHistory(tooOld, "7").length, 1);
});

test("filterHistory with little or no data", () => {
  assert.deepEqual(filterHistory([], "7"), []);
  assert.deepEqual(filterHistory(null, "7"), []);
  const one = [{ checkedAt: history[0].checkedAt, position: null }];
  assert.deepEqual(filterHistory(one, "7"), one);
});
