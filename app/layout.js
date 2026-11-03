import "@fontsource-variable/newsreader/wght.css";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "../lib/theme.mjs";
import ThemeSync from "../components/ThemeSync";

export const metadata = {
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
        <footer className="site-footer">
          Search data via{" "}
          <a href="https://serpapi.com" target="_blank" rel="noopener noreferrer">
            SerpApi
          </a>
        </footer>
      </body>
    </html>
  );
}
