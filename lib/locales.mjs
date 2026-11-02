/**
 * The countries and languages a query can be tracked in (Google's gl and hl values), plus the
 * validation for them. Pure, no I/O: shared by the Add Query form (what the dropdowns offer) and
 * POST /api/queries (what it accepts). The defaults match what the app did before this was
 * configurable, so existing queries behave the same.
 */
export const DEFAULT_COUNTRY = "in";
export const DEFAULT_LANGUAGE = "en";

export const COUNTRIES = [
  { code: "in", label: "India" },
  { code: "us", label: "United States" },
  { code: "gb", label: "United Kingdom" },
  { code: "ca", label: "Canada" },
  { code: "au", label: "Australia" },
  { code: "sg", label: "Singapore" },
  { code: "ae", label: "United Arab Emirates" },
  { code: "de", label: "Germany" },
  { code: "fr", label: "France" },
  { code: "es", label: "Spain" },
  { code: "br", label: "Brazil" },
  { code: "id", label: "Indonesia" },
  { code: "za", label: "South Africa" },
  { code: "jp", label: "Japan" },
];

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "ta", label: "Tamil" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "ar", label: "Arabic" },
  { code: "id", label: "Indonesian" },
  { code: "ja", label: "Japanese" },
];

function pick(value, list, fallback, name) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return fallback;
  if (!list.some((item) => item.code === code)) {
    throw new Error(`${name} must be one of: ${list.map((item) => item.code).join(", ")}`);
  }
  return code;
}

/** Blank values fall back to the defaults; an unknown value throws an Error with a user-readable message. */
export function normalizeLocale({ country, language } = {}) {
  return {
    country: pick(country, COUNTRIES, DEFAULT_COUNTRY, "country"),
    language: pick(language, LANGUAGES, DEFAULT_LANGUAGE, "language"),
  };
}
