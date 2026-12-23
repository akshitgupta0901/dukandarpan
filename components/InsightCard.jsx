"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "../lib/fetch-json.mjs";
import { formatDayTime, formatFullDate } from "../lib/format-date.mjs";
import BenchmarkPanel from "./BenchmarkPanel";
import { useToast } from "./Toaster";
import { LinesSkeleton } from "./Skeleton";

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hinglish", label: "Hinglish" },
];

/**
 * Competitor teardown card, written from the search results already stored for
 * this business. On mount (and whenever the selected business or the language
 * changes) this only ever GETs the cached text -- recomputing it (POST) happens
 * strictly on the button click below, never automatically. The cache holds one
 * language at a time, so switching language shows an empty card until
 * "Get advice" is clicked. When there is nothing to compare (the business isn't
 * in the top 20, or no other listing was found) the text is the older rule-based
 * advice, which is English only. `onInsightChange` lets the parent use the
 * current text (the WhatsApp summary).
 */

export default function InsightCard({ businessId, onInsightChange }) {
  const [insight, setInsight] = useState(null);
  const [generatedAt, setGeneratedAt] = useState(null);
  const [benchmark, setBenchmark] = useState(null);
  const [fresh, setFresh] = useState(false);
  const [language, setLanguage] = useState("en"); // what the owner asked for
  const [textLanguage, setTextLanguage] = useState("en"); // what the shown text is actually in
  const [loading, setLoading] = useState(false); // writing new advice (the button)
  const [fetching, setFetching] = useState(true); // reading the stored advice
  const toast = useToast();
  const [error, setError] = useState(null);

  function applyInsight(json) {
    setInsight(json.insight);
    setGeneratedAt(json.generatedAt);
    setFresh(json.fresh);
    setTextLanguage(json.language ?? "en");
  }

  useEffect(() => {
    let cancelled = false;
    setInsight(null);
    setGeneratedAt(null);
    setFresh(false);
    setError(null);
    setFetching(true);
    fetchJson(`/api/businesses/${businessId}/insight?lang=${language}`)
      .then((json) => !cancelled && applyInsight(json))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setFetching(false));
    return () => {
      cancelled = true;
    };
  }, [businessId, language]);

  useEffect(() => {
    let cancelled = false;
    setBenchmark(null);
    // The comparison reads the stored search response (no credits), so it loads with the card.
    fetchJson(`/api/businesses/${businessId}/benchmark`)
      .then((json) => !cancelled && setBenchmark(json))
      .catch(() => {}); // optional extra: the recommendation still works without it
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  useEffect(() => {
    onInsightChange?.(insight);
  }, [insight]);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson(`/api/businesses/${businessId}/insight?lang=${language}`, { method: "POST" });
      applyInsight(json);
      toast({ message: "Advice updated", tone: "success" });
    } catch (err) {
      setError(err.message);
      toast({ message: `Couldn't write the advice: ${err.message}`, tone: "error" });
    } finally {
      setLoading(false);
    }
  }

  const buttonLabel = insight ? "Refresh advice" : "Get advice";

  return (
    <div className="card">
      <div className="alerts-header">
        <h3 className="card-title">Competitor teardown</h3>
        <div className="card-actions">
          <div className="lang-toggle" role="group" aria-label="Recommendation language">
            {LANGUAGES.map((l) => (
              <button
                key={l.value}
                type="button"
                className={`lang-option ${language === l.value ? "active" : ""}`}
                aria-pressed={language === l.value}
                disabled={loading}
                onClick={() => setLanguage(l.value)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button className="btn" onClick={handleGenerate} disabled={loading}>
            {loading ? "Working…" : buttonLabel}
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading || fetching ? (
        <LinesSkeleton lines={3} label={loading ? "Writing the advice" : "Loading the advice"} />
      ) : insight ? (
        <div>
          <p className="insight-text">{insight}</p>
          <p className="alert-meta">
            Updated <span title={formatFullDate(generatedAt)}>{formatDayTime(generatedAt)}</span>
            {!fresh && " · more than 24h old"}
            {language === "hinglish" && textLanguage !== "hinglish" && " · Hinglish isn't available right now, so this is in English"}
          </p>
        </div>
      ) : (
        <p className="empty-state">
          {language === "hinglish"
            ? 'No Hinglish advice yet. Press "Get advice" to write one.'
            : 'No advice yet. Press "Get advice" for advice based on this business\'s rank history and competitors.'}
        </p>
      )}

      <BenchmarkPanel data={benchmark} />
    </div>
  );
}
