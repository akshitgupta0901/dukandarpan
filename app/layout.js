import "./globals.css";

export const metadata = {
  title: "DukanDarpan",
  description: "Local search rank tracking for small businesses",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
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
