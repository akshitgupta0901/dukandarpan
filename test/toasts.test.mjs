import { test } from "node:test";
import assert from "node:assert/strict";
import { makeToast, addToast, removeToast, TOAST_DURATION_MS, ACTION_MIN_MS, MAX_TOASTS } from "../lib/toasts.mjs";

test("makeToast fills in the tone and how long it stays", () => {
  assert.deepEqual(makeToast({ message: " Search added " }, 1), { id: "1", message: "Search added", tone: "info", durationMs: TOAST_DURATION_MS.info, action: null });
  assert.equal(makeToast({ message: "Couldn't copy", tone: "error" }, 2).durationMs, TOAST_DURATION_MS.error);
  assert.ok(TOAST_DURATION_MS.error > TOAST_DURATION_MS.success);
  assert.equal(makeToast({ message: "x", tone: "loud" }, 3).tone, "info");
  assert.equal(makeToast({ message: "x", durationMs: 1200 }, 4).durationMs, 1200);
});

test("a toast with an action stays long enough to use it", () => {
  const undo = { label: "Undo", onClick: () => {} };
  assert.equal(makeToast({ message: "Stopped tracking", action: undo }, 1).durationMs, ACTION_MIN_MS);
  assert.equal(makeToast({ message: "Stopped tracking", action: undo, durationMs: 15000 }, 1).durationMs, 15000);
  assert.equal(makeToast({ message: "x", action: { label: "", onClick: () => {} } }, 1).action, null);
  assert.equal(makeToast({ message: "x", action: { label: "Undo" } }, 1).action, null);
});

test("no message, no toast", () => {
  for (const bad of [null, {}, { message: "" }, { message: "   " }]) assert.equal(makeToast(bad, 1), null);
  assert.deepEqual(addToast([], null), []);
});

test("only the newest few are kept, and a repeat replaces the earlier one", () => {
  let list = [];
  for (let i = 1; i <= MAX_TOASTS + 2; i++) list = addToast(list, makeToast({ message: `m${i}` }, i));
  assert.deepEqual(list.map((t) => t.id), ["3", "4", "5"]);
  list = addToast(list, makeToast({ message: "m4" }, 9));
  assert.deepEqual(list.map((t) => t.id), ["3", "5", "9"]);
});

test("removeToast", () => {
  const list = [makeToast({ message: "a" }, 1), makeToast({ message: "b" }, 2)];
  assert.deepEqual(removeToast(list, 1).map((t) => t.id), ["2"]);
  assert.deepEqual(removeToast(list, "9"), list);
});
