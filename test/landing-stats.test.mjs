import { test, describe, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { loadLandingStats } from "../lib/landing-stats.mjs";

const ENV = { DATABASE_URL: "postgres://test" };

/** A stand-in for the tagged-template `sql`: records the query text and answers with `result`. */
function fakeSql(result) {
  const calls = [];
  const fn = (strings, ...values) => {
    calls.push(strings.join("?"));
    return typeof result === "function" ? result() : Promise.resolve(result);
  };
  fn.calls = calls;
  return fn;
}

describe("loadLandingStats", () => {
  // The hidden path logs a warning on purpose; keep it out of the test output, and check it fires.
  let warn;
  beforeEach(() => {
    warn = mock.method(console, "warn", () => {});
  });
  afterEach(() => mock.restoreAll());

  test("stopped searches, and shops tracked only by them, leave the counts; stored checks stay", async () => {
    const sql = fakeSql([{ searches: "4", checks: "120", shops: "11" }]);
    await loadLandingStats({ sql, env: ENV });
    const text = sql.calls[0].replace(/\s+/g, " ");
    const part = (name) => {
      const m = new RegExp(`\\(SELECT ((?:(?!\\) AS ").)*)\\) AS "${name}"`).exec(text);
      assert.ok(m, `no ${name} count`);
      return m[1];
    };
    assert.match(part("searches"), /q\.is_demo = false AND q\.archived_at IS NULL/);
    // a shop counts once if any live search tracks it: DISTINCT over tracking rows of live searches only
    assert.match(part("shops"), /count\(DISTINCT t\.business_id\) FROM tracking t JOIN queries q .* q\.archived_at IS NULL/);
    assert.doesNotMatch(part("checks"), /archived_at/, "checks already stored still count");
  });

  test("returns the three counts (Postgres count() comes back as strings)", async () => {
    const sql = fakeSql([{ searches: "4", checks: "120", shops: "11" }]);
    assert.deepEqual(await loadLandingStats({ sql, env: ENV }), { searches: 4, checks: 120, shops: 11 });
    assert.equal(sql.calls.length, 1);
  });

  test("every count leaves out demo rows, and the query only reads", async () => {
    const sql = fakeSql([{ searches: 1, checks: 1, shops: 1 }]);
    await loadLandingStats({ sql, env: ENV });
    const text = sql.calls[0];
    assert.equal((text.match(/is_demo = false/g) ?? []).length, 3);
    assert.match(text, /^\s*SELECT/);
    assert.doesNotMatch(text, /\b(INSERT|UPDATE|DELETE)\b/i);
  });

  test("hidden (null) without DATABASE_URL, and the database is never touched", async () => {
    const sql = fakeSql([{ searches: 1, checks: 1, shops: 1 }]);
    assert.equal(await loadLandingStats({ sql, env: {} }), null);
    assert.equal(sql.calls.length, 0);
  });

  test("hidden (null) when the database is unreachable", async () => {
    const sql = fakeSql(() => Promise.reject(new Error("fetch failed")));
    assert.equal(await loadLandingStats({ sql, env: ENV }), null);
    assert.equal(warn.mock.callCount(), 1);
    assert.match(warn.mock.calls[0].arguments[0], /fetch failed/);
  });

  test("hidden (null) when the database is too slow", async () => {
    const sql = fakeSql(() => new Promise(() => {}));
    assert.equal(await loadLandingStats({ sql, env: ENV, timeoutMs: 20 }), null);
  });

  test("hidden (null) when the query itself throws (e.g. a missing column)", async () => {
    const sql = () => {
      throw new Error('column "is_demo" does not exist');
    };
    assert.equal(await loadLandingStats({ sql, env: ENV }), null);
  });

  test("never zeros or junk: hidden when nothing is tracked or a count is unreadable", async () => {
    assert.equal(await loadLandingStats({ sql: fakeSql([{ searches: "0", checks: "0", shops: "0" }]), env: ENV }), null);
    assert.equal(await loadLandingStats({ sql: fakeSql([{ searches: "3", checks: "0", shops: "2" }]), env: ENV }), null);
    assert.equal(await loadLandingStats({ sql: fakeSql([{ searches: "x", checks: "1", shops: "1" }]), env: ENV }), null);
    assert.equal(await loadLandingStats({ sql: fakeSql([]), env: ENV }), null);
  });
});
