import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDay, formatDayTime, formatFullDate } from "../lib/format-date.mjs";

// Built from local parts, so the expected text holds in any timezone.
const NOW = new Date(2026, 11, 23, 9, 0);

test("this year's dates leave the year out", () => {
  assert.equal(formatDayTime(new Date(2026, 9, 7, 22, 49), NOW), "7 Oct, 10:49 pm");
  assert.equal(formatDay(new Date(2026, 0, 1), NOW), "1 Jan");
});

test("other years show the year", () => {
  assert.equal(formatDayTime(new Date(2025, 9, 7, 22, 49), NOW), "7 Oct 2025, 10:49 pm");
  assert.equal(formatDay(new Date(2027, 1, 3), NOW), "3 Feb 2027");
});

test("midnight, noon and single-digit minutes", () => {
  assert.equal(formatDayTime(new Date(2026, 4, 2, 0, 5), NOW), "2 May, 12:05 am");
  assert.equal(formatDayTime(new Date(2026, 4, 2, 12, 0), NOW), "2 May, 12:00 pm");
  assert.equal(formatDayTime(new Date(2026, 4, 2, 11, 59), NOW), "2 May, 11:59 am");
});

test("the tooltip form always has the weekday and year", () => {
  assert.equal(formatFullDate(new Date(2026, 9, 7, 22, 49)), "Wednesday 7 October 2026, 10:49 pm");
});

test("ISO strings work, and missing or invalid dates give an empty string", () => {
  const iso = new Date(2026, 9, 7, 22, 49).toISOString();
  assert.equal(formatDayTime(iso, NOW), "7 Oct, 10:49 pm");
  for (const bad of [null, undefined, "", "not a date"]) {
    assert.equal(formatDay(bad, NOW), "");
    assert.equal(formatDayTime(bad, NOW), "");
    assert.equal(formatFullDate(bad), "");
  }
});
