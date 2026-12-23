"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchJson } from "../lib/fetch-json.mjs";
import { terrainLayout, chooseGeoView, GEO_VIEW_STORAGE_KEY } from "../lib/geo-terrain.mjs";
import { useResolvedTheme } from "./useResolvedTheme";
import { webglAvailable } from "./webgl";
import { gridCredits } from "../lib/geo-grid.mjs";
import { formatScanWait } from "../lib/scan-wait.mjs";
import { formatDay, formatDayTime, formatFullDate } from "../lib/format-date.mjs";
import { compareScans, changeCell } from "../lib/geo-scan-compare.mjs";
import { MAPS_RESULTS_LIMIT } from "../lib/rank-limit.mjs";
import { useToast } from "./Toaster";
import { GridSkeleton } from "./Skeleton";
import {
  heatmapCell,
  cellAriaLabel,
  listingsAtPoint,
  describeCell,
  formatRadius,
  formatCoords,
  RADIUS_CHOICES,
} from "../lib/geo-grid-view.mjs";

// three.js and the terrain scene are only downloaded when someone opens the 3D view.
const GeoTerrain = dynamic(() => import("./three/GeoTerrain"), { ssr: false, loading: () => null });


/** If the 3D view throws (a graphics driver problem, say), go back to the flat grid instead of breaking the card. */
class TerrainBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// Compare mode: each point coloured by how the rank changed, and the change written in the cell.
const CHANGE_LEGEND = [
  { status: "better", text: "Better, places gained (+3)" },
  { status: "same", text: "Same (0)" },
  { status: "worse", text: "Worse, places lost (-2)" },
  { status: "new", text: `Newly in top ${MAPS_RESULTS_LIMIT}` },
  { status: "lost", text: `Lost from top ${MAPS_RESULTS_LIMIT}` },
  { status: "unknown", text: "Could not be compared (n/a)" },
];

/**
 * "23 Dec · 5 × 5 · top 3: 16% · avg #6.2" for the scan pickers: date and grid size first, so a phone that
 * cuts the end off still shows which scan it is. The area is shown above the grid.
 */
function scanOptionLabel(item) {
  const parts = [formatDay(item.createdAt), `${item.gridSize} × ${item.gridSize}`];
  if (item.top3Share !== null) parts.push(`top 3: ${Math.round(item.top3Share * 100)}%`);
  if (item.avgRank !== null) parts.push(`avg #${item.avgRank}`);
  return parts.join(" · ");
}

// One clay colour, darker means a better rank (lib/rank-badge.mjs, TONE_BAND). Every cell also shows its rank.
const LEGEND = [
  { tone: "green", text: "#1 to #3" },
  { tone: "amber", text: "#4 to #10" },
  { tone: "neutral", text: "#11 to #20" },
  { tone: "crimson", text: "Not in top 20 (–)" },
  { tone: "muted", text: "Could not be checked (n/a)" },
];

const clamp = (n, max) => Math.min(Math.max(n, 0), max);
const middle = (size) => ({ row: Math.floor((size - 1) / 2), col: Math.floor((size - 1) / 2) });

/**
 * "Local grid": the business's map rank from a grid of points around the tracked location, as a
 * heatmap you can click through. Loading it reads stored data only (no credits). Starting a new scan
 * is a separate, confirmed action that costs one search credit per point; the server enforces the
 * once-a-day limit and refuses demo data, this card only mirrors that so the button isn't a dead end.
 * The parent keys this component by business id, so everything resets when another business is picked.
 */
export default function GeoGridCard({ business }) {
  const [view, setView] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selected, setSelected] = useState(null); // { row, col }
  const [size, setSize] = useState(5);
  const [radiusM, setRadiusM] = useState(1500);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);
  const toast = useToast();
  // Scan history: every stored scan, the one shown (null = the newest) and the one it is compared with.
  const [scans, setScans] = useState([]);
  const [scanId, setScanId] = useState(null);
  const [compareId, setCompareId] = useState(null);
  const [compareScan, setCompareScan] = useState(null);
  const [compareError, setCompareError] = useState(null);
  const loadRequest = useRef(0); // only the newest load may update the card (a slow older response is dropped)
  const cellRefs = useRef(new Map());
  const focusAfterSelect = useRef(false);
  // "flat" on the server and the first render, then whatever suits the device (lib/geo-terrain.mjs).
  const [viewMode, setViewMode] = useState("flat");
  const [can3d, setCan3d] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [ready3d, setReady3d] = useState(false);
  const [inView, setInView] = useState(true);
  const terrainRef = useRef(null);
  const theme = useResolvedTheme();

  useEffect(() => {
    const webgl = webglAvailable();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stored = null;
    try {
      stored = localStorage.getItem(GEO_VIEW_STORAGE_KEY);
    } catch {
      stored = null;
    }
    setCan3d(webgl);
    setReduceMotion(reduce);
    setViewMode(chooseGeoView({ stored, webgl, reduceMotion: reduce, width: window.innerWidth }));
  }, []);

  function pickView(mode) {
    setViewMode(mode);
    try {
      localStorage.setItem(GEO_VIEW_STORAGE_KEY, mode);
    } catch {
      // storage can be blocked; the choice then lasts for this visit only
    }
  }

  // Stop drawing the 3D view while it is scrolled out of sight or the tab is hidden.
  useEffect(() => {
    const el = terrainRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    let visible = true;
    let onScreen = true;
    const update = () => setInView(visible && onScreen);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    observer.observe(el);
    const onVisibility = () => {
      visible = document.visibilityState !== "hidden";
      update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [viewMode, view]);

  const load = useCallback(
    async ({ firstLoad = false, id = null } = {}) => {
      const request = ++loadRequest.current;
      try {
        const query = id === null ? "" : `?scan=${id}`;
        const json = await fetchJson(`/api/businesses/${business.id}/geo-scan${query}`, undefined, "Couldn't load the local grid, try again");
        if (request !== loadRequest.current) return true; // a newer pick is on its way
        setView(json);
        setLoadError(null);
        if (firstLoad) {
          setSize(json.options.defaultSize);
          setRadiusM(json.options.defaultRadiusM);
        }
        // Start on the middle point of the scan, the one at the tracked location.
        setSelected(json.scan ? middle(json.scan.gridSize) : null);
        return true;
      } catch (err) {
        if (request !== loadRequest.current) return true;
        setLoadError(err.message);
        return false;
      }
    },
    [business.id]
  );

  const loadScans = useCallback(async () => {
    try {
      const json = await fetchJson(`/api/businesses/${business.id}/geo-scans`);
      setScans(json.scans);
    } catch {
      setScans([]); // the pickers are an extra: without the list the card still shows the newest scan
    }
  }, [business.id]);

  useEffect(() => {
    load({ firstLoad: true });
    loadScans();
  }, [load, loadScans]);

  async function pickScan(id) {
    const shown = view?.scan?.id ?? null;
    setScanId(id);
    // If that scan can't be loaded, the picker goes back to the scan still on screen and the comparison stays.
    if (!(await load({ id }))) setScanId(shown);
    else if (id === compareId) setCompareId(null); // a scan can't be compared with itself
  }

  // The scan to compare with is loaded on its own (stored data only); the diff is worked out below.
  useEffect(() => {
    if (compareId === null) {
      setCompareScan(null);
      setCompareError(null);
      return undefined;
    }
    let cancelled = false;
    setCompareScan(null);
    fetchJson(`/api/businesses/${business.id}/geo-scan?scan=${compareId}`, undefined, "Couldn't load that scan, try again")
      .then((json) => {
        if (cancelled) return;
        setCompareScan(json.scan);
        setCompareError(null);
      })
      .catch((err) => !cancelled && setCompareError(err.message));
    return () => {
      cancelled = true;
    };
  }, [business.id, compareId]);

  // After an arrow key, move keyboard focus to the newly selected cell.
  useEffect(() => {
    if (focusAfterSelect.current && selected) {
      cellRefs.current.get(`${selected.row}:${selected.col}`)?.focus();
      focusAfterSelect.current = false;
    }
  }, [selected]);

  async function runScan() {
    setRunning(true);
    setRunError(null);
    try {
      const result = await fetchJson(
        `/api/businesses/${business.id}/geo-scan`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ size, radiusM, confirmCredits: gridCredits(size) }),
        },
        "Couldn't run the scan, try again"
      );
      const failed = result.failedPoints > 0 ? ` · ${result.failedPoints} point${result.failedPoints === 1 ? "" : "s"} could not be checked` : "";
      toast({ message: `Scan finished · used ${result.searchCalls} search credit${result.searchCalls === 1 ? "" : "s"}${failed}`, tone: "success" });
      // Show the new scan, newest first in the pickers, with no comparison.
      setScanId(null);
      setCompareId(null);
      await Promise.all([load(), loadScans()]);
    } catch (err) {
      setRunError(err.message);
      toast({ message: `The scan didn't run: ${err.message}`, tone: "error" });
    } finally {
      setConfirming(false);
      setRunning(false);
    }
  }

  function onCellKeyDown(event, point, gridSize) {
    const last = gridSize - 1;
    let { row, col } = point;
    if (event.key === "ArrowRight") col += 1;
    else if (event.key === "ArrowLeft") col -= 1;
    else if (event.key === "ArrowDown") row += 1;
    else if (event.key === "ArrowUp") row -= 1;
    else if (event.key === "Home") col = 0;
    else if (event.key === "End") col = last;
    else return;
    event.preventDefault();
    focusAfterSelect.current = true;
    setSelected({ row: clamp(row, last), col: clamp(col, last) });
  }

  const scan = view?.scan ?? null;
  const selectedPoint = scan && selected ? scan.points.find((p) => p.row === selected.row && p.col === selected.col) : null;
  const cells = useMemo(() => (scan ? terrainLayout(scan.points, scan.gridSize) : []), [scan]);
  // Changes always read from the older scan to the newer one, whichever of the two is shown.
  const comparison = useMemo(() => {
    if (!scan || !compareScan) return null;
    const [older, newer] = Date.parse(compareScan.createdAt) <= Date.parse(scan.createdAt) ? [compareScan, scan] : [scan, compareScan];
    const result = compareScans(older, newer);
    if (!result.ok) return result;
    // The grid shows the selected scan's points; key the changes by point for it.
    return { ...result, older, newer, byKey: new Map(result.cells.map((c) => [`${c.row}:${c.col}`, c])) };
  }, [scan, compareScan]);
  const comparing = Boolean(comparison?.ok);
  // Comparing is a flat view: the coloured changes are drawn on the 2D grid.
  const show3d = viewMode === "3d" && can3d && !comparing;

  useEffect(() => {
    if (!show3d) setReady3d(false);
  }, [show3d]);
  const credits = gridCredits(size);

  let controlsNote = null;
  if (view && !view.isDemo && !view.canScan && !running) controlsNote = `Scanned recently. Next scan available in ${formatScanWait(view.cooldownRemainingMs)}.`;
  if (running) controlsNote = `Scanning ${size * size} points… this can take up to a minute.`;

  return (
    <div className="card" id="geo-grid-card">
      <h3 className="card-title">
        Local grid — {business.name}
      </h3>
      <p className="card-subtitle">
        Your rank on Google Maps from different points around {view?.queryText ? `"${view.queryText}"` : "the tracked location"}. Rank
        changes block by block, so a shop can be #2 at its own door and nowhere to be seen a kilometre away.
      </p>

      {loadError && <div className="error-banner">{loadError}</div>}
      {!view && !loadError && <GridSkeleton />}

      {view && !scan && (
        <p className="empty-state">
          {view.isDemo ? "No sample scan has been stored for this demo yet." : "No scan yet. Run one below to see how your rank changes around the area."}
        </p>
      )}

      {scan && scans.length > 1 && (
        <div className="geo-pickers">
          <div className="field">
            <label htmlFor={`geo-scan-${business.id}`}>Scan</label>
            <select id={`geo-scan-${business.id}`} value={scanId ?? scans[0].id} onChange={(e) => pickScan(Number(e.target.value))}>
              {scans.map((item) => (
                <option key={item.id} value={item.id}>
                  {scanOptionLabel(item)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`geo-compare-${business.id}`}>Compare with</label>
            <select
              id={`geo-compare-${business.id}`}
              value={compareId ?? ""}
              onChange={(e) => setCompareId(e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">No comparison</option>
              {scans
                .filter((item) => item.id !== scan.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {scanOptionLabel(item)}
                  </option>
                ))}
            </select>
          </div>
        </div>
      )}
      {compareError && <p className="inline-error geo-compare-note">{compareError}</p>}
      {comparison && !comparison.ok && <p className="note geo-compare-note">{comparison.reason}</p>}

      {scan && (
        <div className="geo-layout">
          <div className="geo-map">
            <div className="geo-caption-row">
              <p className="geo-caption">
                North is {show3d ? "at the back" : "up"} · {scan.gridSize} × {scan.gridSize} points · {formatRadius(scan.radiusM)} each way from the centre
              </p>
              {can3d && !comparing && (
                <div className="geo-view-toggle" role="group" aria-label="How to show the grid">
                  <button type="button" aria-pressed={!show3d} onClick={() => pickView("flat")}>
                    Flat
                  </button>
                  <button type="button" aria-pressed={show3d} onClick={() => pickView("3d")}>
                    3D
                  </button>
                </div>
              )}
            </div>
            {show3d ? (
              <div
                ref={terrainRef}
                className={`geo-3d${ready3d ? " is-ready" : ""}`}
                role="group"
                tabIndex={0}
                aria-label="3D view of your rank at each point, north at the back. Taller pillars mean a better rank. Use the arrow keys to move between points; the selected point is described next to the view."
                onKeyDown={(e) => selectedPoint && onCellKeyDown(e, selectedPoint, scan.gridSize)}
              >
                <TerrainBoundary onError={() => setCan3d(false)}>
                  <GeoTerrain
                    cells={cells}
                    gridSize={scan.gridSize}
                    selectedKey={selected ? `${selected.row}:${selected.col}` : null}
                    onSelect={(row, col) => setSelected({ row, col })}
                    theme={theme}
                    active={inView}
                    reduceMotion={reduceMotion}
                    onReady={() => setReady3d(true)}
                  />
                </TerrainBoundary>
                {!ready3d && <p className="geo-3d-loading">Building the 3D view…</p>}
                <p className="geo-3d-hint" aria-hidden="true">
                  Taller means a better rank · drag to turn · click a pillar
                </p>
              </div>
            ) : (
              <div
                className="geo-grid"
                style={{ "--geo-size": scan.gridSize }}
                role="group"
                aria-label="Your rank at each point of the scanned area, north at the top. Use the arrow keys to move between points."
              >
                {scan.points.map((p) => {
                  const change = comparing ? comparison.byKey.get(`${p.row}:${p.col}`) ?? { status: "unknown" } : null;
                  const shown = change ? changeCell(change) : null;
                  const cell = heatmapCell(p);
                  const isSelected = selected?.row === p.row && selected?.col === p.col;
                  return (
                    <button
                      key={`${p.row}:${p.col}`}
                      type="button"
                      ref={(el) => {
                        if (el) cellRefs.current.set(`${p.row}:${p.col}`, el);
                        else cellRefs.current.delete(`${p.row}:${p.col}`);
                      }}
                      className={change ? `geo-cell geo-change geo-change-${change.status}` : `geo-cell geo-cell-${cell.tone}`}
                      style={{ "--d": Math.hypot(p.row - (scan.gridSize - 1) / 2, p.col - (scan.gridSize - 1) / 2).toFixed(2) }}
                      aria-pressed={isSelected}
                      aria-label={shown ? `Row ${p.row + 1} of ${scan.gridSize}, column ${p.col + 1}: ${shown.label}` : cellAriaLabel(p, scan.gridSize)}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setSelected({ row: p.row, col: p.col })}
                      onKeyDown={(e) => onCellKeyDown(e, p, scan.gridSize)}
                    >
                      {shown ? shown.text : cell.text}
                    </button>
                  );
                })}
              </div>
            )}
            {comparing ? (
              <ul className="geo-legend" aria-label="Colour key for the changes">
                {CHANGE_LEGEND.map((item) => (
                  <li key={item.status} className="geo-legend-item">
                    <span className={`geo-swatch geo-change-${item.status}`} aria-hidden="true" />
                    {item.text}
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="geo-legend" aria-label="Colour key">
                {LEGEND.map((item) => (
                  <li key={item.tone} className="geo-legend-item">
                    <span className={`geo-swatch geo-cell-${item.tone}`} aria-hidden="true" />
                    {item.text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="geo-detail" aria-live="polite">
            {comparing ? (
              <p className="geo-summary">
                {formatDay(comparison.older.createdAt)} to {formatDay(comparison.newer.createdAt)}: {comparison.summary}
              </p>
            ) : (
              scan.summaryText && <p className="geo-summary">{scan.summaryText}</p>
            )}
            <p className="note">
              {scan.isDemo ? <>Sample scan for <span title={formatFullDate(scan.createdAt)}>{formatDay(scan.createdAt)}</span>, generated for the demo.</> : <>Scanned <span title={formatFullDate(scan.createdAt)}>{formatDayTime(scan.createdAt)}</span>.</>}
            </p>
            {selectedPoint && (
              <>
                <h4 className="geo-detail-title">
                  Point {selectedPoint.row + 1}, {selectedPoint.col + 1}
                </h4>
                <p className="note">{formatCoords(selectedPoint.lat, selectedPoint.lng)}</p>
                <p className="geo-detail-text">{describeCell(selectedPoint)}</p>
                {comparing && comparison.byKey.get(`${selectedPoint.row}:${selectedPoint.col}`) && (
                  <p className="geo-detail-text">
                    {formatDay(comparison.older.createdAt)} to {formatDay(comparison.newer.createdAt)}:{" "}
                    {changeCell(comparison.byKey.get(`${selectedPoint.row}:${selectedPoint.col}`)).label}.
                  </p>
                )}
                {listingsAtPoint(selectedPoint).length > 0 && (
                  <ul className="geo-listings">
                    {listingsAtPoint(selectedPoint).map((entry) => (
                      <li key={entry.position} className={entry.isYou ? "geo-listing-you" : undefined}>
                        <span className="geo-listing-pos">#{entry.position}</span>
                        <span className="geo-listing-main">
                          <span>
                            {entry.title}
                            {entry.isYou && <span className="geo-you"> (you)</span>}
                          </span>
                          {entry.reviews != null && (
                            <span className="competitor-meta">
                              {entry.rating != null ? `Rated ${entry.rating.toFixed(1)} · ` : ""}
                              {entry.reviews.toLocaleString()} reviews
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {view && view.isDemo && <p className="note geo-demo-note">Sample data. Live scans are turned off for this business.</p>}

      {view && !view.isDemo && (
        <div className="geo-controls">
          <div className="field">
            <label htmlFor="geo-size">Grid size</label>
            <select id="geo-size" value={size} onChange={(e) => setSize(Number(e.target.value))} disabled={running || confirming}>
              {view.options.sizes.map((s) => (
                <option key={s.size} value={s.size}>
                  {s.size} × {s.size} ({s.credits} credits)
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="geo-radius">Area covered</label>
            <select id="geo-radius" value={radiusM} onChange={(e) => setRadiusM(Number(e.target.value))} disabled={running || confirming}>
              {RADIUS_CHOICES.map((r) => (
                <option key={r} value={r}>
                  {formatRadius(r)} each way
                </option>
              ))}
            </select>
          </div>
          {!confirming ? (
            <button className="btn" type="button" onClick={() => setConfirming(true)} disabled={!view.canScan || running}>
              Run scan
            </button>
          ) : (
            <div className="geo-confirm" role="group" aria-label="Confirm the scan">
              <span>
                This uses {credits} search credits. Run it?
              </span>
              <button className="btn" type="button" onClick={runScan} disabled={running}>
                {running ? "Scanning…" : "Yes, run it"}
              </button>
              <button className="btn btn-subtle" type="button" onClick={() => setConfirming(false)} disabled={running}>
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
      {controlsNote && <p className="note geo-controls-note">{controlsNote}</p>}
      {runError && (
        <p className="inline-error" role="alert">
          {runError}
        </p>
      )}
    </div>
  );
}
