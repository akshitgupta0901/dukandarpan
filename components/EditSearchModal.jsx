"use client";

import { useEffect, useState } from "react";
import Modal from "./Modal";
import { LinesSkeleton } from "./Skeleton";
import { fetchJson } from "../lib/fetch-json.mjs";
import { COUNTRIES, LANGUAGES, DEFAULT_COUNTRY, DEFAULT_LANGUAGE } from "../lib/locales.mjs";

/**
 * "Edit" for a search this browser manages: the business name, the search text, the place, country and
 * language. The place is only looked up again when it changed (the server decides, lib/query-manage.mjs).
 * The owner key goes in a header; the server checks it.
 */
export default function EditSearchModal({ business, ownerKey, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // The search's current details (place, country, language) come from the stored searches list.
  useEffect(() => {
    let cancelled = false;
    fetchJson("/api/queries", undefined, "Couldn't load the search")
      .then((json) => {
        if (cancelled) return;
        const q = json.queries.find((x) => x.id === business.queryId);
        if (!q) throw new Error("This search is no longer being tracked.");
        setForm({
          businessName: business.name,
          queryText: q.queryText,
          location: q.locationText ?? `${q.lat},${q.lng}`,
          country: q.country ?? DEFAULT_COUNTRY,
          language: q.language ?? DEFAULT_LANGUAGE,
        });
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, [business.queryId, business.name]);

  const update = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await fetchJson(
        `/api/queries/${business.queryId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-Owner-Key": ownerKey },
          body: JSON.stringify({ businessId: business.id, ...form }),
        },
        "Couldn't save the changes"
      );
      onSaved(result);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Edit this search" titleId="edit-search-title" onClose={onClose}>
      <div className="modal-body">
        {loadError && <div className="error-banner">{loadError}</div>}
        {!form && !loadError && <LinesSkeleton lines={5} label="Loading the search" />}
        {form && (
          <form onSubmit={save} className="edit-search-form">
            <div className="form-grid">
              <div className="field field-span-2">
                <label htmlFor="edit-business">Business name</label>
                <input id="edit-business" required value={form.businessName} onChange={(e) => update("businessName", e.target.value)} />
              </div>
              <div className="field field-span-2">
                <label htmlFor="edit-query">Search text</label>
                <input id="edit-query" required value={form.queryText} onChange={(e) => update("queryText", e.target.value)} />
              </div>
              <div className="field field-span-2">
                <label htmlFor="edit-location">Place</label>
                <input id="edit-location" required value={form.location} onChange={(e) => update("location", e.target.value)} aria-describedby="edit-location-note" />
                <p className="note" id="edit-location-note">
                  A place name, or exact &ldquo;lat,lng&rdquo;. A new place is looked up again; the same place keeps its map position.
                </p>
              </div>
              <div className="field">
                <label htmlFor="edit-country">Country</label>
                <select id="edit-country" value={form.country} onChange={(e) => update("country", e.target.value)}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-language">Result language</label>
                <select id="edit-language" value={form.language} onChange={(e) => update("language", e.target.value)}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-actions">
              <button className="btn dash-add-btn" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button className="btn btn-subtle" type="button" onClick={onClose}>
                Cancel
              </button>
              {error && (
                <span className="form-message error" role="alert">
                  {error}
                </span>
              )}
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
