import "@fontsource-variable/newsreader/wght.css";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "../lib/theme.mjs";
import ThemeSync from "../components/ThemeSync";
import SiteFooter from "../components/SiteFooter";
import { SITE_URL } from "../lib/site-meta.mjs";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "DukanDarpan",
  description: "Local search rank tracking for small businesses",
};

export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: the inline script below sets data-theme before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeSync />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
