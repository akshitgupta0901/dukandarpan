/**
 * Site-wide metadata for link previews: the site's address, the share card's text and colours.
 * Plain data, used by app/layout.js, app/page.js and the generated images (app/opengraph-image.js,
 * app/twitter-image.js, app/apple-icon.js).
 */
export const PRODUCTION_URL = "https://dukandarpan.vercel.app";
export const LOCAL_URL = "http://localhost:3001";

/**
 * The address link previews resolve against (Next.js metadataBase). Only the production deploy uses the real
 * domain; a Vercel preview deploy uses its own address (VERCEL_URL has no protocol), so its share image is the
 * one it serves; anywhere else is a local run.
 */
export function siteUrl(env = process.env) {
  if (env.VERCEL_ENV === "production") return PRODUCTION_URL;
  const host = String(env.VERCEL_URL ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (host) return `https://${host}`;
  return LOCAL_URL;
}
export const SITE_NAME = "DukanDarpan";
export const SITE_TAGLINE = "A mirror for your shop";
export const SITE_LINE = "See where your shop shows up on Google Maps";
export const HOME_TITLE = "DukanDarpan: a mirror for your shop";
export const HOME_DESCRIPTION = "See where your shop shows up on Google Maps, who is beating it, and what to fix.";

/** The light theme's paper, ink and clay (see the variables at the top of app/globals.css). */
export const SHARE_COLORS = { page: "#faf9f5", ink: "#141413", muted: "#55534e", clay: "#d97757", line: "#e8e6dc" };
export const SHARE_SIZE = { width: 1200, height: 630 };

/** Next.js metadata for the homepage: Open Graph and Twitter card (the images come from the files above). */
export function homeMetadata() {
  return {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    openGraph: {
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      type: "website",
      siteName: SITE_NAME,
      locale: "en_IN",
      url: "/",
    },
    twitter: {
      card: "summary_large_image",
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
    },
  };
}
