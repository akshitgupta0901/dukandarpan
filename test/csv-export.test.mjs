import { test } from "node:test";
import assert from "node:assert/strict";
import { loadHistoryCsv, historyRows, competitorRows, competitorsCsv } from "../lib/csv-export.mjs";

/** A tagged-template double: answers each query in turn and records the SQL text. */
function sqlDouble(...answers) {
  const calls = [];
  const sql = (strings, ...values) => {
    calls.push({ text: strings.join("?"), values });
    return Promise.resolve(answers.shift() ?? []);
  };
  return { sql, calls };
}

test("rank history: one row per check, blanks where there is no rank", async () => {
  const { sql, calls } = sqlDouble(
    [{ id: 14, name: "Brew & Bloom Cafe" }],
    [
      { checkedAt: "2026-10-06T17:19:13.555Z", position: 2, found: true, organicPosition: null, organicChecked: false, queryText: "cafe near Katpadi", country: "in" },
      { checkedAt: "2026-10-07T17:19:13.555Z", position: null, found: false, organicPosition: 4, organicChecked: true, queryText: "cafe near Katpadi", country: "in" },
    ]
  );
  const out = await loadHistoryCsv(14, { sql });
  assert.equal(out.filename, "dukandarpan-brew-bloom-cafe-rank-history.csv");
  assert.equal(
    out.csv,
    "﻿checked_at_utc,map_rank,found_in_top_20,organic_rank,query,country\r\n" +
      "2026-10-06 17:19:13 UTC,2,yes,,cafe near Katpadi,IN\r\n" +
      "2026-10-07 17:19:13 UTC,,no,4,cafe near Katpadi,IN\r\n"
  );
  // reads stored data only, and only this business
  assert.ok(calls.every((c) => /^\s*SELECT/i.test(c.text)));
  assert.deepEqual(calls[1].values, [14]);
});

test("rank history: unknown business is null, and a business with no checks gets just the header", async () => {
  assert.equal(await loadHistoryCsv(99, { sql: sqlDouble([]).sql }), null);
  const out = await loadHistoryCsv(5, { sql: sqlDouble([{ id: 5, name: "शर्मा मिठाई" }], []).sql });
  assert.equal(out.filename, "dukandarpan-business-5-rank-history.csv");
  assert.equal(out.csv, "﻿checked_at_utc,map_rank,found_in_top_20,organic_rank,query,country\r\n");
});

test("rank history: a query name with commas and quotes stays one cell", () => {
  const [row] = historyRows([{ checkedAt: "2026-10-07T00:00:00Z", position: 1, found: true, organicChecked: true, organicPosition: 1, queryText: 'chai, "best" in Pune', country: "in" }]);
  assert.equal(row.query, 'chai, "best" in Pune'); // escaped by toCsv
  assert.ok(competitorsCsv({ business: { id: 1, name: "x" }, competitors: [] }).csv.startsWith("﻿rank,name"));
});

test("competitors: the card's list, with growth only where it was measured", () => {
  const data = {
    business: { id: 14, name: "Brew & Bloom Cafe" },
    competitors: [
      { position: 1, title: "Mocha Meadow Cafe", rating: 4.6, reviews: 543, reviewsGained: 15, growthDays: 7 },
      { position: 2, title: "Chai, Coffee & \"More\"", rating: null, reviews: null, reviewsGained: null, growthDays: 7 },
    ],
  };
  assert.deepEqual(competitorRows(data)[1], { rank: 2, name: 'Chai, Coffee & "More"', rating: null, reviews: null, reviewsGained: null, growthDays: null });
  const { filename, csv } = competitorsCsv(data);
  assert.equal(filename, "dukandarpan-brew-bloom-cafe-competitors.csv");
  assert.equal(
    csv,
    "﻿rank,name,rating,reviews,reviews_gained_this_week,measured_over_days\r\n" +
      "1,Mocha Meadow Cafe,4.6,543,15,7\r\n" +
      '2,"Chai, Coffee & ""More""",,,,\r\n'
  );
});
