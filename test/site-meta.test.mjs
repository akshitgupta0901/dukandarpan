import { test } from "node:test";
import assert from "node:assert/strict";
import { homeMetadata, SITE_URL, SITE_NAME, SHARE_SIZE, SHARE_COLORS } from "../lib/site-meta.mjs";

test("the homepage has Open Graph and a large Twitter card", () => {
  const meta = homeMetadata();
  assert.equal(meta.openGraph.type, "website");
  assert.equal(meta.openGraph.siteName, SITE_NAME);
  assert.equal(meta.openGraph.locale, "en_IN");
  assert.equal(meta.openGraph.title, meta.title);
  assert.equal(meta.openGraph.description, meta.description);
  assert.equal(meta.twitter.card, "summary_large_image");
});

test("the site address and share card size are what link previews expect", () => {
  assert.equal(new URL(SITE_URL).href, "https://dukandarpan.vercel.app/");
  assert.deepEqual(SHARE_SIZE, { width: 1200, height: 630 });
  for (const c of Object.values(SHARE_COLORS)) assert.match(c, /^#[0-9a-f]{6}$/);
});
