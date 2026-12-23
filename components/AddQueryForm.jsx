"use client";

import { useEffect, useRef, useState } from "react";
import { fetchJson } from "../lib/fetch-json.mjs";
import { parseTrackParams } from "../lib/track-params.mjs";
import { COUNTRIES, LANGUAGES, DEFAULT_COUNTRY, DEFAULT_LANGUAGE } from "../lib/locales.mjs";
import { useToast } from "./Toaster";
import { TableSkeleton } from "./Skeleton";
import { fetchStopped } from "./StoppedSearches";
import { parseClaim } from "../lib/owner-keys-store.mjs";

const initialForm = {
  queryText: "",
  category: "",
  location: "",
  country: DEFAULT_COUNTRY,
  language: DEFAULT_LANGUAGE,
  businessNames: "",
};

export default function AddQueryForm({ onAdded, ownerKeys = {}, onResume }) {
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null); // shown next to the button as well as in a toast
  const [resumable, setResumable] = useState(null); // a stopped search with this text that this browser may resume
  const [existingQueries, setExistingQueries] = useState([]);
  const [loadingQueries, setLoadingQueries] = useState(true);
  const [prefilled, setPrefilled] = useState(false);
  const cardRef = useRef(null);
  const toast = useToast();

  async function loadQueries() {
    setLoadingQueries(true);
    try {
      const json = await fetchJson("/api/queries");
      setExistingQueries(json.queries);
    } catch {
      // non-fatal -- the "existing queries" list is a convenience, not load-bearing
    } finally {
      setLoadingQueries(false);
    }
  }

  useEffect(() => {
    loadQueries();
  }, []);

  // Arriving from the homepage's "Check your shop" box (/dashboard?business=...&query=...): fill the form in,
  // bring it into view and focus the first field still to fill. Nothing is sent until "Add query" is pressed.
  useEffect(() => {
    // A manage link (?claim=...&query=<id>) shares the "query" name with the homepage form: it is not a prefill.
    if (parseClaim(window.location.search, window.location.hash)) return undefined;
    const params = parseTrackParams(window.location.search);
    if (!params) return undefined;
    setForm((f) => ({
      ...f,
      queryText: params.query,
      category: params.category || f.category,
      location: params.location || f.location,
      businessNames: params.business,
    }));
    setPrefilled(true);

    const card = cardRef.current;
    // The first field still to fill; when the search gave both a category and a place, the "Add query" button.
    const firstEmpty = !params.category ? "#category" : !params.location ? "#location" : "button[type=submit]";
    const target = card?.querySelector(firstEmpty);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bringIntoView = () => card?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    // The cards above load their data after this runs and push the form down, so keep it in view while the
    // page grows (for a few seconds at most), unless the visitor has started scrolling or typing.
    let moved = false;
    const stop = () => {
      moved = true;
    };
    window.addEventListener("wheel", stop, { passive: true, once: true });
    window.addEventListener("touchstart", stop, { passive: true, once: true });
    window.addEventListener("keydown", stop, { once: true });
    window.addEventListener("pointerdown", stop, { once: true });
    const frame = requestAnimationFrame(() => {
      target?.focus({ preventScroll: true });
      bringIntoView();
    });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => !moved && bringIntoView()) : null;
    observer?.observe(document.body);
    const done = setTimeout(() => observer?.disconnect(), 6000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
      observer?.disconnect();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
    };
  }, []);

  function updateField(name, value) {
    setForm((f) => ({ ...f, [name]: value }));
    if (name === "queryText") setResumable(null); // the Resume offer was for the text as it was
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResumable(null);

    const businessNames = form.businessNames
      .split("\n")
      .map((n) => n.trim())
      .filter(Boolean);

    try {
      const json = await fetchJson(
        "/api/queries",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            queryText: form.queryText,
            category: form.category,
            location: form.location,
            country: form.country,
            language: form.language,
            businessNames,
          }),
        },
        "Couldn't add the query, try again"
      );
      const count = json.businessesAdded.length;
      const businesses = count ? ` with ${count} business${count === 1 ? "" : "es"}` : "";
      toast({
        message: json.created
          ? `Search added: "${json.query.queryText}" (${json.query.category})${businesses}. This browser can edit or stop it.`
          : `"${json.query.queryText}" was already tracked${count ? `: added ${count} business${count === 1 ? "" : "es"} to it` : ""}. Its owner's settings are unchanged.`,
        tone: "success",
      });
      setForm(initialForm);
      loadQueries();
      // The parent keeps the owner key (sent only now, only for a new search) in this browser.
      onAdded?.(json);
    } catch (err) {
      // Text of a search this browser stopped: offer Resume instead of only an error (the server checks the key).
      if (err.code === "stopped") {
        const norm = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
        const mine = (await fetchStopped(ownerKeys).catch(() => [])).find((q) => norm(q.queryText) === norm(form.queryText));
        if (mine) {
          setResumable(mine);
          return;
        }
      }
      setError(err.message);
      toast({ message: `Couldn't add the search: ${err.message}`, tone: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card add-query-card" id="add-query" ref={cardRef}>
      <h3 className="card-title">Track a new search</h3>
      <p className="card-subtitle">
        Location can be a city/place name (geocoded automatically) or exact "lat,lng". A place name also lets
        us track your rank in the regular Google results; coordinates track the map only.
      </p>
      {prefilled && (
        <p className="prefill-note" role="status">
          Filled in from the homepage. Check the details, then press Add query. Nothing is searched until you do.
        </p>
      )}
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="queryText">Query text</label>
            <input
              id="queryText"
              required
              placeholder="e.g. coffee shop in Koramangala"
              value={form.queryText}
              onChange={(e) => updateField("queryText", e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="category">Category</label>
            <input
              id="category"
              required
              placeholder="e.g. cafe"
              value={form.category}
              onChange={(e) => updateField("category", e.target.value)}
            />
          </div>
          <div className="field field-span-2">
            <label htmlFor="location">Location</label>
            <input
              id="location"
              required
              placeholder='e.g. "Koramangala, Bangalore" or "12.9352,77.6146"'
              value={form.location}
              onChange={(e) => updateField("location", e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="country">Country</label>
            <select id="country" value={form.country} onChange={(e) => updateField("country", e.target.value)}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="language">Result language</label>
            <select id="language" value={form.language} onChange={(e) => updateField("language", e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field field-span-2">
            <label htmlFor="businessNames">Businesses to track (one per line, optional)</label>
            <textarea
              id="businessNames"
              rows={3}
              placeholder={"Third Wave Coffee\nBlue Tokai"}
              value={form.businessNames}
              onChange={(e) => updateField("businessNames", e.target.value)}
            />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? "Adding…" : "Add query"}
          </button>
          {error && <span className="form-message error">{error}</span>}
          {resumable && (
            <span className="form-message resume-offer" role="status">
              You stopped tracking &ldquo;{resumable.queryText}&rdquo; in this browser.{" "}
              <button
                type="button"
                className="btn btn-subtle"
                onClick={async () => {
                  if (await onResume?.(resumable)) {
                    setResumable(null);
                    setForm(initialForm);
                  }
                }}
              >
                Resume it
              </button>
            </span>
          )}
        </div>
      </form>

      <div className="existing-queries">
        {loadingQueries ? (
          <TableSkeleton rows={2} label="Loading the searches" />
        ) : existingQueries.length === 0 ? (
          "No queries yet."
        ) : (
          <table className="mini-table">
            <thead>
              <tr>
                <th>Query</th>
                <th>Category</th>
                <th>Country</th>
                <th className="coord">Lat</th>
                <th className="coord">Lng</th>
              </tr>
            </thead>
            <tbody>
              {existingQueries.map((q) => (
                <tr key={q.id}>
                  <td>{q.queryText}</td>
                  <td>{q.category}</td>
                  <td>{(q.country ?? DEFAULT_COUNTRY).toUpperCase()}</td>
                  <td className="coord">{Number(q.lat).toFixed(4)}</td>
                  <td className="coord">{Number(q.lng).toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
