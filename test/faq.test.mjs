import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { FAQ, faqJsonLd, answerText, jsonLdScript } from "../lib/faq.mjs";
import { COUNTRIES, LANGUAGES } from "../lib/locales.mjs";
import { CHECK_COOLDOWN_MS } from "../lib/check-cooldown.mjs";

describe("FAQ", () => {
  test("has the planned questions, each with 1 to 3 short sentences", () => {
    assert.deepEqual(FAQ.map((f) => f.q), [
      "Is it free?",
      "Do I need to sign up or connect Google?",
      "How often is my rank checked?",
      "What is the local grid?",
      "Which countries and languages work?",
      "How do Telegram alerts work?",
      "Can I track competitors?",
      "Where does the data come from?",
    ]);
    for (const f of FAQ) {
      const sentences = answerText(f).split(/(?<=[.?!])\s+(?=[A-Z0-9“"])/);
      assert.ok(sentences.length >= 1 && sentences.length <= 3, `${f.q}: ${sentences.length} sentences`);
    }
  });

  test("the numbers it quotes come from the code", () => {
    const locales = answerText(FAQ.find((f) => f.q.startsWith("Which countries")));
    assert.ok(locales.includes(`${COUNTRIES.length} countries`));
    assert.ok(locales.includes(`${LANGUAGES.length} result languages`));
    for (const name of ["India", "United States", "Japan"]) assert.ok(COUNTRIES.some((c) => c.label === name));
    for (const name of ["English", "Hindi", "Tamil"]) assert.ok(LANGUAGES.some((l) => l.label === name));
    assert.equal(CHECK_COOLDOWN_MS, 60 * 60 * 1000);
    assert.ok(answerText(FAQ.find((f) => f.q.startsWith("How often"))).includes("once an hour"));
  });
});

describe("faqJsonLd", () => {
  test("is a valid FAQPage with the same text as the visible FAQ", () => {
    const ld = JSON.parse(jsonLdScript(faqJsonLd()));
    assert.equal(ld["@context"], "https://schema.org");
    assert.equal(ld["@type"], "FAQPage");
    assert.equal(ld.mainEntity.length, FAQ.length);
    ld.mainEntity.forEach((entry, i) => {
      assert.equal(entry["@type"], "Question");
      assert.equal(entry.name, FAQ[i].q);
      assert.equal(entry.acceptedAnswer["@type"], "Answer");
      assert.equal(entry.acceptedAnswer.text, FAQ[i].a.join(" "));
    });
  });

  test("the script text cannot close its tag early", () => {
    const out = jsonLdScript({ text: "</script><b>" });
    assert.ok(!out.includes("<"));
    assert.deepEqual(JSON.parse(out), { text: "</script><b>" });
  });
});
