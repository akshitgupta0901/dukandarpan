"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "../lib/fetch-json.mjs";
import { formatDay, formatFullDate } from "../lib/format-date.mjs";

/** The server reads at most this many keys per request; a browser with more sends its newest searches' keys. */
const MAX_KEYS = 50;

/** The stopped searches this browser holds keys for (the server checks each key), or [] when there are none. */
export async function fetchStopped(ownerKeys) {
  const newest = Object.entries(ownerKeys ?? {})
    .sort(([a], [b]) => Number(b) - Number(a))
    .slice(0, MAX_KEYS);
  if (newest.length === 0) return [];
  const json = await fetchJson(
    "/api/queries/stopped",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: Object.fromEntries(newest) }) },
    "Couldn't load stopped searches"
  );
  return json.stopped;
}

/**
 * A quiet list of the searches this browser stopped tracking, each with Resume. It only appears in a browser
 * that holds the key for at least one stopped search; everyone else sees nothing.
 */
export default function StoppedSearches({ ownerKeys, refreshKey = 0, onResume, busyId = null }) {
  const [stopped, setStopped] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchStopped(ownerKeys)
      .then((list) => !cancelled && setStopped(list))
      .catch(() => !cancelled && setStopped([])); // an extra: if it can't load, the section simply isn't shown
    return () => {
      cancelled = true;
    };
  }, [ownerKeys, refreshKey]);

  if (stopped.length === 0) return null;
  return (
    <div className="card stopped-card">
      <h3 className="card-title">Stopped searches</h3>
      <p className="card-subtitle">You stopped tracking these in this browser. They aren&apos;t checked and don&apos;t use credits until you resume them.</p>
      <ul className="stopped-list">
        {stopped.map((q) => (
          <li key={q.id}>
            <span className="stopped-main">
              <span className="business-name">&ldquo;{q.queryText}&rdquo;</span>
              <span className="note">
                {q.category} · stopped <span title={formatFullDate(q.archivedAt)}>{formatDay(q.archivedAt)}</span>
              </span>
            </span>
            <button type="button" className="btn btn-subtle" onClick={() => onResume(q)} disabled={busyId === q.id}>
              Resume
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
