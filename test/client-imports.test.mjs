import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Browser code must not (even indirectly) import server-only code: the production build fails on
 * node: modules and the database driver, and it would ship server code to visitors. This walks the imports
 * of every component marked "use client" and fails with the chain that leads to a server-only file.
 */
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER_ONLY = /from\s+["'](node:[a-z/]+|@neondatabase\/serverless|node-cron|next\/server)["']|require\(["']node:/;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

function relativeImports(file, text) {
  const out = [];
  for (const m of text.matchAll(/(?:from\s+|import\s+)["'](\.{1,2}\/[^"']+)["']/g)) {
    let target = path.resolve(path.dirname(file), m[1]);
    for (const candidate of [target, `${target}.js`, `${target}.jsx`, `${target}.mjs`, path.join(target, "index.js")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        out.push(candidate);
        break;
      }
    }
  }
  return out;
}

function findServerOnly(start) {
  const seen = new Set();
  const stack = [[start, [start]]];
  while (stack.length) {
    const [file, chain] = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = fs.readFileSync(file, "utf8");
    if (SERVER_ONLY.test(text)) return chain;
    for (const next of relativeImports(file, text)) stack.push([next, [...chain, next]]);
  }
  return null;
}

test('no component marked "use client" reaches server-only code through its imports', () => {
  const clients = walk(path.join(ROOT, "components")).filter(
    (f) => /\.(jsx?|mjs)$/.test(f) && /^\s*["']use client["']/.test(fs.readFileSync(f, "utf8"))
  );
  assert.ok(clients.length > 10, "found the client components");
  for (const file of clients) {
    const chain = findServerOnly(file);
    assert.equal(chain, null, chain && `server-only code reachable from the browser: ${chain.map((f) => path.relative(ROOT, f)).join(" -> ")}`);
  }
});

test("the scan itself catches a server-only import (sanity check of this test)", () => {
  const tmp = path.join(ROOT, "test", ".tmp-client-imports");
  fs.mkdirSync(tmp, { recursive: true });
  try {
    fs.writeFileSync(path.join(tmp, "a.mjs"), 'import "./b.mjs";\n');
    fs.writeFileSync(path.join(tmp, "b.mjs"), 'import fs from "node:fs";\nexport default fs;\n');
    const chain = findServerOnly(path.join(tmp, "a.mjs"));
    assert.deepEqual(chain?.map((f) => path.basename(f)), ["a.mjs", "b.mjs"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
