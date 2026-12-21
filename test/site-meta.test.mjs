import { test } from "node:test";
import assert from "node:assert/strict";
import { homeMetadata, siteUrl, PRODUCTION_URL, LOCAL_URL, SITE_NAME, SHARE_SIZE, SHARE_COLORS } from "../lib/site-meta.mjs";

test("the homepage has Open Graph and a large Twitter card", () => {
  const meta = homeMetadata();
  assert.equal(meta.openGraph.type, "website");
  assert.equal(meta.openGraph.siteName, SITE_NAME);
  assert.equal(meta.openGraph.locale, "en_IN");
  assert.equal(meta.openGraph.title, meta.title);
  assert.equal(meta.openGraph.description, meta.description);
  assert.equal(meta.twitter.card, "summary_large_image");
});

test("siteUrl: the production domain only on the production deploy", () => {
  assert.equal(PRODUCTION_URL, "https://dukandarpan.vercel.app");
  assert.equal(siteUrl({ VERCEL_ENV: "production", VERCEL_URL: "dukandarpan-abc123.vercel.app" }), PRODUCTION_URL);
});

test("siteUrl: a preview deploy uses its own address, so its share image exists", () => {
  assert.equal(siteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "dukandarpan-git-v2-me.vercel.app" }), "https://dukandarpan-git-v2-me.vercel.app");
  assert.equal(siteUrl({ VERCEL_ENV: "development", VERCEL_URL: "x.vercel.app" }), "https://x.vercel.app");
  // tolerates a protocol or trailing slash in the variable
  assert.equal(siteUrl({ VERCEL_URL: "https://y.vercel.app/" }), "https://y.vercel.app");
});

test("siteUrl: localhost on port 3001 when not on Vercel", () => {
  assert.equal(siteUrl({}), LOCAL_URL);
  assert.equal(LOCAL_URL, "http://localhost:3001");
  assert.equal(siteUrl({ VERCEL_URL: "  " }), LOCAL_URL);
  for (const env of [{}, { VERCEL_ENV: "production" }, { VERCEL_URL: "z.vercel.app" }]) assert.doesNotThrow(() => new URL(siteUrl(env)));
});

test("the share card size is what link previews expect", () => {
  assert.deepEqual(SHARE_SIZE, { width: 1200, height: 630 });
  for (const c of Object.values(SHARE_COLORS)) assert.match(c, /^#[0-9a-f]{6}$/);
});
