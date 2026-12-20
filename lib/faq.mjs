/**
 * The landing page FAQ. One list feeds both the visible <details> blocks and the FAQPage JSON-LD,
 * so the two can never say different things. Every answer is checked against STATUS.md and the code
 * (countries and languages from lib/locales.mjs, the cooldown from lib/check-cooldown.mjs).
 */
import { COUNTRIES, LANGUAGES } from "./locales.mjs";

export const FAQ = [
  {
    q: "Is it free?",
    a: [
      "Yes. There are no plans, payments or trials.",
      "It is a small project, so the search budget behind it is limited and it suits a handful of shops.",
    ],
  },
  {
    q: "Do I need to sign up or connect Google?",
    a: [
      "No. There is no account to create and nothing to connect.",
      "It reads Google's public search results, not your Google Business Profile.",
    ],
  },
  {
    q: "How often is my rank checked?",
    a: [
      "Once a day, on a schedule.",
      "You can also press “Run check now” on the dashboard, at most once an hour for each shop.",
    ],
  },
  {
    q: "What is the local grid?",
    a: [
      "A scan of your map rank from a 3 x 3, 5 x 5 or 7 x 7 grid of points around your search's location, shown as a heatmap.",
      "It uses one search per point, asks you to confirm that first, and runs at most once a day per shop.",
    ],
  },
  {
    q: "Which countries and languages work?",
    a: [
      `${COUNTRIES.length} countries, from India and the United States to Japan, and ${LANGUAGES.length} result languages including English, Hindi and Tamil. India and English are the defaults.`,
      "The language applies to regular Google results; map listings come in the search provider's default language.",
    ],
  },
  {
    q: "How do Telegram alerts work?",
    a: [
      "A bot sends a message when a shop drops 3 or more places, falls out of the top 20, or is overtaken by a named competitor.",
      "It sends to the one Telegram chat set up by whoever runs the site, and the same alerts are listed on the dashboard.",
    ],
  },
  {
    q: "Can I track competitors?",
    a: [
      "Yes. You can track several shops on the same search, and the dashboard shows who ranks above you, how fast their reviews grow, and how you compare with the top 3.",
    ],
  },
  {
    q: "Where does the data come from?",
    a: [
      "Google Maps and Google search results, fetched through SerpApi, a search data provider.",
      "Every check is stored, so charts and advice are read from stored results and cost nothing to view.",
    ],
  },
];

/** The answer as one plain string, as the JSON-LD carries it. */
export function answerText(item) {
  return item.a.join(" ");
}

/** schema.org FAQPage for the same questions and answers. */
export function faqJsonLd(items = FAQ) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: answerText(item) },
    })),
  };
}

/** JSON for a <script type="application/ld+json"> tag: `<` is escaped so the text can never close the tag. */
export function jsonLdScript(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
