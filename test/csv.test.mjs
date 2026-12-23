import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv, csvFilename, contentDisposition, csvTime } from "../lib/csv.mjs";

test("plain values pass through; blanks stay blank", () => {
  assert.equal(csvCell("Brew & Bloom Cafe"), "Brew & Bloom Cafe");
  assert.equal(csvCell(3), "3");
  assert.equal(csvCell(4.5), "4.5");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(NaN), "");
  assert.equal(csvCell(true), "yes");
  assert.equal(csvCell(false), "no");
});

test("commas, quotes, line breaks and edge spaces are quoted, quotes doubled", () => {
  assert.equal(csvCell("Chai, Coffee & More"), '"Chai, Coffee & More"');
  assert.equal(csvCell('The "Best" Cafe'), '"The ""Best"" Cafe"');
  assert.equal(csvCell("Line one\nLine two"), '"Line one\nLine two"');
  assert.equal(csvCell(" padded "), '" padded "');
});

test("a text cell can never run as a formula", () => {
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell("+91 98765"), "'+91 98765");
  assert.equal(csvCell("@cafe"), "'@cafe");
  assert.equal(csvCell(-3), "-3"); // real numbers are left alone
});

test("Hindi and other non-English names survive, with a BOM for Excel", () => {
  const csv = toCsv([{ key: "name", header: "name" }, { key: "rank", header: "map_rank" }], [{ name: "शर्मा मिठाई भंडार", rank: 2 }, { name: "Café Laylat, Vellore", rank: null }]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.equal(csv, '\uFEFFname,map_rank\r\nशर्मा मिठाई भंडार,2\r\n"Café Laylat, Vellore",\r\n');
});

test("parsing it back gives the same cells", () => {
  const rows = [{ a: 'x,"y"', b: "line\nbreak" }, { a: "plain", b: "" }];
  const csv = toCsv([{ key: "a", header: "a" }, { key: "b", header: "b" }], rows).slice(1);
  // a small RFC 4180 reader
  const out = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && csv[i + 1] === "\n") {
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
      i++;
    } else {
      cell += ch;
    }
  }
  assert.deepEqual(out, [["a", "b"], ['x,"y"', "line\nbreak"], ["plain", ""]]);
});

test("file names", () => {
  assert.equal(csvFilename("Brew & Bloom Cafe", 14, "rank-history"), "dukandarpan-brew-bloom-cafe-rank-history.csv");
  assert.equal(csvFilename("Café Laylat", 10, "competitors"), "dukandarpan-cafe-laylat-competitors.csv");
  assert.equal(csvFilename("शर्मा मिठाई", 7, "rank-history"), "dukandarpan-business-7-rank-history.csv");
  assert.equal(csvFilename("", 3, "competitors"), "dukandarpan-business-3-competitors.csv");
});

test("Content-Disposition carries an ASCII name and the exact UTF-8 name", () => {
  assert.equal(contentDisposition("dukandarpan-cafe-rank-history.csv"), "attachment; filename=\"dukandarpan-cafe-rank-history.csv\"; filename*=UTF-8''dukandarpan-cafe-rank-history.csv");
  assert.match(contentDisposition('a"b.csv'), /^attachment; filename="a_b\.csv"/);
});

test("csvTime", () => {
  assert.equal(csvTime("2026-10-07T17:19:13.555Z"), "2026-10-07 17:19:13 UTC");
  assert.equal(csvTime(null), "");
});
