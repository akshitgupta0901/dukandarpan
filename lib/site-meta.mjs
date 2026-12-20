/**
 * Site-wide metadata for link previews: the canonical address, the share card's text and colours.
 * Plain data, used by app/layout.js, app/page.js and the generated images (app/opengraph-image.js,
 * app/twitter-image.js, app/apple-icon.js).
 */
export const SITE_URL = "https://dukandarpan.vercel.app";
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
