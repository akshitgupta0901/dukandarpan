"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "./BrandMark";
import SectionNav, { goToSection } from "./SectionNav";
import BusinessTable from "./BusinessTable";
import RankChart from "./RankChart";
import CompetitorPanel from "./CompetitorPanel";
import AddQueryForm from "./AddQueryForm";
import AlertsPanel from "./AlertsPanel";
import InsightCard from "./InsightCard";
import GeoGridCard from "./GeoGridCard";
import RunCheckButton from "./RunCheckButton";
import DemoBadge from "./DemoBadge";
import ShareOfVoice from "./ShareOfVoice";
import WhatsAppShare from "./WhatsAppShare";
import ViewRawButton from "./ViewRawButton";
import OverviewStrip from "./OverviewStrip";
import { ToastProvider, useToast } from "./Toaster";
import EditSearchModal from "./EditSearchModal";
import StoppedSearches from "./StoppedSearches";
import { TableSkeleton, ChartSkeleton, TilesSkeleton, ListSkeleton, GridSkeleton } from "./Skeleton";
import { fetchJson } from "../lib/fetch-json.mjs";
import { findPointForAlert } from "../lib/alert-focus.mjs";
import { parseDashboardParams, buildDashboardSearch, isHeroLink } from "../lib/dashboard-url.mjs";
import { overviewStats, nextDailyRun, alertsSince } from "../lib/overview-stats.mjs";
import { RANGES, DEFAULT_RANGE, parseRange, withRange, filterHistory } from "../lib/chart-range.mjs";
import { OWNER_KEYS_STORAGE_KEY, parseOwnerKeys, withOwnerKey, ownerKeyFor, parseClaim, withoutClaim } from "../lib/owner-keys-store.mjs";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HIGHLIGHT_MS = 4000; // how long a chart point stays highlighted after an alert is clicked
const STALE_AFTER_DAYS = 2;
const COUNT_REFRESH_MS = 10 * 60 * 1000; // the 7-day alert count follows the clock in 10-minute steps

/** Whole days since the newest check in `businesses`, or null if it's fresh (or nothing was ever checked). */
function staleDaysAgo(businesses) {
  const times = businesses.map((b) => b.checkedAt).filter(Boolean).map((iso) => new Date(iso).getTime());
  if (times.length === 0) return null;
  const ageMs = Date.now() - Math.max(...times);
  return ageMs > STALE_AFTER_DAYS * MS_PER_DAY ? Math.floor(ageMs / MS_PER_DAY) : null;
}

/** The dashboard, inside the toast provider so every card can confirm what it did. */
export default function Dashboard(props) {
  return (
    <ToastProvider>
      <DashboardView {...props} />
    </ToastProvider>
  );
}

function readOwnerKeys() {
  try {
    return parseOwnerKeys(localStorage.getItem(OWNER_KEYS_STORAGE_KEY));
  } catch {
    return {}; // storage can be blocked; this browser then manages nothing
  }
}

function saveOwnerKeys(keys) {
  try {
    localStorage.setItem(OWNER_KEYS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // storage can be blocked: the key then lasts for this visit only
  }
}

function DashboardView({ cronSchedule = null }) {
  const toast = useToast();
  // Owner keys this browser holds ({ queryId: key }): the searches it may edit or stop (lib/owner-keys-store.mjs).
  const [ownerKeys, setOwnerKeys] = useState({});
  const [editing, setEditing] = useState(false);
  const [managing, setManaging] = useState(false);
  const [stoppedKey, setStoppedKey] = useState(0); // reloads the "Stopped searches" list
  const [resumingId, setResumingId] = useState(null);
  const categoriesRef = useRef([]); // the latest category list, for Stop tracking / Undo
  const activeCategoryRef = useRef(null);
  const tabsRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [demoCategories, setDemoCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [categoriesError, setCategoriesError] = useState(null);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);

  const [businesses, setBusinesses] = useState([]);
  const [businessesFor, setBusinessesFor] = useState(null); // which category `businesses` belongs to
  const [businessesLoading, setBusinessesLoading] = useState(false);
  const [businessesError, setBusinessesError] = useState(null);

  const [selectedId, setSelectedId] = useState(null);
  const [history, setHistory] = useState([]);
  const [competitors, setCompetitors] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [insightText, setInsightText] = useState(null); // the card's current recommendation, for the WhatsApp summary
  const [detailRefreshKey, setDetailRefreshKey] = useState(0); // bumped after a check to re-fetch history/competitors
  const [historyFor, setHistoryFor] = useState(null); // which business `history` belongs to (it lags selectedId while loading)

  // Clicking an alert: { businessId, at } waits here until that business's history has loaded,
  // then the chart is scrolled into view and the matching point highlighted for a few seconds.
  const [focusRequest, setFocusRequest] = useState(null);
  const [highlightAt, setHighlightAt] = useState(null);
  const focusRef = useRef(null);
  focusRef.current = focusRequest;
  const highlightTimer = useRef(null);
  const scrollTimer = useRef(null);

  // The Alerts section loads its own pages (components/AlertsPanel.jsx); bumping this reloads it after a check.
  const [alertsRefreshKey, setAlertsRefreshKey] = useState(0);
  // The Overview tile's count: this business's alerts in the last 7 days, counted on the server.
  const [alertCount, setAlertCount] = useState({ for: null, count: null, status: "loading" });
  // "Now" for the Overview tiles: moves on every minute and when the tab comes back, so the next daily check
  // and the 7-day alert window never go stale on a page left open.
  const [now, setNow] = useState(() => Date.now());

  // The view lives in the address bar (?category=...&business=...). A business asked for by the URL waits here
  // until its category's list has loaded. The next address-bar write is a new history entry ("push") after a
  // click, and replaces the current one otherwise (the first load, a refresh), so back/forward step between views.
  const wantedBusinessRef = useRef(null);
  const historyModeRef = useRef("replace");
  // The rank chart's range (?range=7|30|90|all, 30 days when absent). Changing it replaces the address, so the
  // back button still steps between views, not between ranges.
  const [range, setRange] = useState(DEFAULT_RANGE);
  const rangeRef = useRef(range);
  rangeRef.current = range;

  useEffect(() => {
    setRange(parseRange(new URLSearchParams(window.location.search).get("range")));
  }, []);

  function changeRange(next) {
    const r = parseRange(next);
    setRange(r);
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${withRange(search, r)}${hash}`);
  }

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60 * 1000);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Keys from earlier visits, and a manage link from npm run query:claim (#claim=<key>&query=<id>): the key is
  // stored in this browser and taken out of the address bar straight away.
  useEffect(() => {
    let keys = readOwnerKeys();
    const { search, hash, pathname } = window.location;
    const claim = parseClaim(search, hash);
    if (claim) {
      keys = withOwnerKey(keys, claim.queryId, claim.key);
      saveOwnerKeys(keys);
      const clean = withoutClaim(search, hash);
      window.history.replaceState(window.history.state, "", `${pathname}${clean.search}${clean.hash}`);
      toast({ message: "This browser can now edit or stop that search.", tone: "success" });
    } else if (/[?&#]claim=/.test(`${search}${hash}`)) {
      const clean = withoutClaim(search, hash);
      window.history.replaceState(window.history.state, "", `${pathname}${clean.search}${clean.hash}`);
      toast({ message: "That manage link isn't complete. Ask for a new one.", tone: "error" });
    }
    setOwnerKeys(keys);
  }, [toast]);

  // On a phone the category tabs scroll sideways: keep the chosen one in view (the row only, never the page).
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.querySelector(".tab.active");
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    const left = tab.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + tab.offsetWidth > row.scrollLeft + row.clientWidth - 28) {
      row.scrollTo({ left: Math.max(0, left - 12), behavior: "auto" });
    }
  }, [activeCategory, categories]);

  // A fresh load starts at the top. Browsers otherwise restore the old scroll position on reload, which lands
  // somewhere arbitrary once the cards have loaded. (The homepage-form link still scrolls to the Add form itself.)
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  }, []);

  async function loadCategories() {
    try {
      const json = await fetchJson("/api/categories");
      setCategories(json.categories);
      setDemoCategories(json.demoCategories ?? []);
      categoriesRef.current = json.categories;
      setCategoriesLoaded(true);
      setActiveCategory((current) => {
        // Keep the current tab unless it is gone (its last search was stopped).
        if (current && json.categories.includes(current)) return current;
        const fromUrl = parseDashboardParams(window.location.search);
        if (fromUrl.category && json.categories.includes(fromUrl.category)) {
          wantedBusinessRef.current = fromUrl.businessId;
          return fromUrl.category;
        }
        return json.categories[0] ?? null;
      });
    } catch (err) {
      setCategoriesError(err.message);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  const countStep = Math.floor(now / COUNT_REFRESH_MS);
  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    setAlertCount({ for: selectedId, count: null, status: "loading" });
    fetchJson(`/api/alerts?count=1&businessId=${selectedId}&since=${encodeURIComponent(alertsSince(Date.now()))}`)
      .then((json) => !cancelled && setAlertCount({ for: selectedId, count: json.count, status: "ready" }))
      .catch(() => !cancelled && setAlertCount({ for: selectedId, count: null, status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [selectedId, alertsRefreshKey, countStep]);

  useEffect(() => {
    if (!activeCategory) return;
    let cancelled = false;
    setBusinessesLoading(true);
    setBusinessesError(null);
    fetchJson(`/api/businesses?category=${encodeURIComponent(activeCategory)}`)
      .then((json) => {
        if (cancelled) return;
        setBusinesses(json.businesses);
        setBusinessesFor(activeCategory);
        // An alert click or the address bar may have asked for a specific business in this category.
        const wanted = focusRef.current?.businessId ?? wantedBusinessRef.current;
        wantedBusinessRef.current = null;
        const wantedHere = json.businesses.some((b) => b.id === wanted);
        setSelectedId(wantedHere ? wanted : json.businesses[0]?.id ?? null);
        if (focusRef.current && !wantedHere) setFocusRequest(null);
      })
      .catch((err) => !cancelled && setBusinessesError(err.message))
      .finally(() => !cancelled && setBusinessesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCategory]);

  useEffect(() => {
    if (!selectedId) {
      setHistory([]);
      setHistoryFor(null);
      setCompetitors(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    Promise.all([
      fetchJson(`/api/businesses/${selectedId}/history`),
      fetchJson(`/api/businesses/${selectedId}/competitors`),
    ])
      .then(([historyJson, competitorsJson]) => {
        if (cancelled) return;
        setHistory(historyJson.history);
        setHistoryFor(selectedId);
        setCompetitors(competitorsJson);
      })
      .catch((err) => !cancelled && setBusinessesError(err.message))
      .finally(() => !cancelled && setDetailLoading(false));
    return () => {
      cancelled = true;
    };
  }, [selectedId, detailRefreshKey]);

  // Once the clicked alert's business is selected AND its history has loaded: find the chart point the
  // alert came from, scroll to the chart and highlight it. If no point is close enough in time, it only scrolls.
  useEffect(() => {
    if (!focusRequest || detailLoading || historyFor !== focusRequest.businessId || selectedId !== focusRequest.businessId) return;

    const point = findPointForAlert(history, focusRequest.at);
    // An alert older than the chosen range: widen the chart so the point can be shown.
    if (point && !filterHistory(history, rangeRef.current).some((p) => p.checkedAt === point)) changeRange("all");
    setHighlightAt(point);
    setFocusRequest(null);

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // The timers live in refs, not in this effect's cleanup: setFocusRequest(null) above re-runs the effect,
    // and a cleanup would cancel them straight away.
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      document.getElementById("rank-history-card")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    }, 60);

    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightAt(null), HIGHLIGHT_MS);
  }, [focusRequest, detailLoading, historyFor, selectedId, history]);

  useEffect(
    () => () => {
      clearTimeout(highlightTimer.current);
      clearTimeout(scrollTimer.current);
    },
    []
  );

  // Write the current view to the address bar once the selected business belongs to the shown category.
  useEffect(() => {
    if (!activeCategory || businessesLoading || businessesFor !== activeCategory) return;
    if (selectedId !== null && !businesses.some((b) => b.id === selectedId)) return;
    const mode = historyModeRef.current;
    historyModeRef.current = "replace";
    const { search, pathname, hash } = window.location;
    const next = buildDashboardSearch(search, { category: activeCategory, businessId: selectedId });
    if (next === search) return;
    // Arriving from the homepage form, leave its fields in place (a reload pre-fills the Add form again) until
    // the visitor picks a view themselves.
    if (mode !== "push" && isHeroLink(search)) return;
    window.history[mode === "push" ? "pushState" : "replaceState"](window.history.state, "", `${pathname}${next}${hash}`);
  }, [activeCategory, businessesLoading, businessesFor, selectedId, businesses]);

  // Back/forward: show the view the address bar now describes.
  useEffect(() => {
    function onPopState() {
      setRange(parseRange(new URLSearchParams(window.location.search).get("range")));
      if (categories.length === 0) return;
      // An address with no known category (the homepage-form link, or a bare /dashboard) means the default view.
      const parsed = parseDashboardParams(window.location.search);
      const known = parsed.category && categories.includes(parsed.category);
      const category = known ? parsed.category : categories[0];
      const businessId = known ? parsed.businessId : null;
      historyModeRef.current = "replace";
      setHighlightAt(null);
      setFocusRequest(null);
      if (category !== activeCategory) {
        wantedBusinessRef.current = businessId;
        setActiveCategory(category);
      } else if (businessId !== null && businesses.some((b) => b.id === businessId)) {
        setSelectedId(businessId);
      } else {
        setSelectedId(businesses[0]?.id ?? null);
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [categories, activeCategory, businesses]);

  function selectCategory(cat) {
    if (cat === activeCategory) return;
    historyModeRef.current = "push";
    setActiveCategory(cat);
  }

  function selectBusiness(id) {
    setHighlightAt(null);
    if (id !== selectedId) historyModeRef.current = "push";
    setSelectedId(id);
  }

  function handleAlertClick(alert) {
    setHighlightAt(null);
    historyModeRef.current = "push";
    setFocusRequest({ businessId: alert.businessId, at: alert.createdAt });
    if (alert.category !== activeCategory && categories.includes(alert.category)) {
      setActiveCategory(alert.category); // the business is picked when this category's list loads
    } else {
      setSelectedId(alert.businessId);
    }
  }

  // Re-fetch the table without touching the loading state or resetting the selection.
  async function refreshBusinesses() {
    if (!activeCategory) return;
    try {
      const json = await fetchJson(`/api/businesses?category=${encodeURIComponent(activeCategory)}`);
      setBusinesses(json.businesses);
      if (!json.businesses.find((b) => b.id === selectedId)) {
        setSelectedId(json.businesses[0]?.id ?? null);
      }
    } catch {
      // keep showing what we have; the next full load surfaces any real problem
    }
  }

  function handleQueryAdded(result) {
    if (result?.ownerKey && result.query?.id) {
      const keys = withOwnerKey(ownerKeys, result.query.id, result.ownerKey);
      setOwnerKeys(keys);
      saveOwnerKeys(keys);
    }
    loadCategories();
    refreshBusinesses();
  }

  async function setArchived(business, key, archived) {
    return fetchJson(
      `/api/queries/${business.queryId}`,
      { method: "PATCH", headers: { "Content-Type": "application/json", "X-Owner-Key": key }, body: JSON.stringify({ archived }) },
      archived ? "Couldn't stop tracking" : "Couldn't undo"
    );
  }

  // "Stop tracking": the search is archived (hidden, never searched again), with an Undo for 10 seconds.
  async function stopTracking(business) {
    const key = ownerKeyFor(ownerKeys, business.queryId);
    if (!key) return;
    setManaging(true);
    try {
      await setArchived(business, key, true);
      setStoppedKey((k) => k + 1);
      historyModeRef.current = "push";
      await loadCategories();
      // If that was the category's last search the tab is gone and the first one opens; otherwise reload the list.
      if (categoriesRef.current.includes(business.category)) await refreshBusinesses();
      toast({
        message: `Stopped tracking "${business.queryText}". It won't be checked again.`,
        tone: "success",
        durationMs: 10000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await setArchived(business, key, false);
              setStoppedKey((k) => k + 1);
              await loadCategories();
              // Back to the business that was stopped, in its own tab.
              if (activeCategoryRef.current === business.category) {
                const json = await fetchJson(`/api/businesses?category=${encodeURIComponent(business.category)}`);
                setBusinesses(json.businesses);
                setSelectedId(business.id);
              } else {
                wantedBusinessRef.current = business.id;
                setActiveCategory(business.category);
              }
              toast({ message: `Tracking "${business.queryText}" again.`, tone: "success" });
            } catch (err) {
              toast({ message: err.message, tone: "error" });
            }
          },
        },
      });
      // The Edit / Stop tracking row is gone with the search: keyboard focus goes to Undo instead of the page top.
      // New toasts are added last, so the newest Undo is this one (another stop a moment ago has its own, older one).
      requestAnimationFrame(() => [...document.querySelectorAll(".toast-action")].at(-1)?.focus({ preventScroll: true }));
    } catch (err) {
      toast({ message: err.message, tone: "error" });
    } finally {
      setManaging(false);
    }
  }

  // "Resume" from the Stopped searches list or the Add form: the search is tracked again and its tab opens.
  async function resumeSearch(stopped) {
    const key = ownerKeyFor(ownerKeys, stopped.id);
    if (!key) return false;
    setResumingId(stopped.id);
    try {
      await fetchJson(
        `/api/queries/${stopped.id}`,
        { method: "PATCH", headers: { "Content-Type": "application/json", "X-Owner-Key": key }, body: JSON.stringify({ archived: false }) },
        "Couldn't resume the search"
      );
      setStoppedKey((k) => k + 1);
      await loadCategories();
      historyModeRef.current = "push";
      if (activeCategoryRef.current === stopped.category) await refreshBusinesses();
      else setActiveCategory(stopped.category);
      toast({ message: `Tracking "${stopped.queryText}" again. The next daily check includes it.`, tone: "success" });
      return true;
    } catch (err) {
      toast({ message: err.message, tone: "error" });
      return false;
    } finally {
      setResumingId(null);
    }
  }

  function handleEdited(result) {
    setEditing(false);
    toast({
      message: result.regeocoded ? "Saved. The place changed, so the next check searches from the new spot." : "Saved.",
      tone: "success",
    });
    loadCategories();
    refreshBusinesses();
  }

  // After "Run check now": new snapshots exist, so refresh the table (and with it
  // the stale-data banner), the chart/competitors, and the alerts list.
  async function handleChecked() {
    setDetailRefreshKey((k) => k + 1);
    setAlertsRefreshKey((k) => k + 1);
    await refreshBusinesses();
  }

  activeCategoryRef.current = activeCategory;
  const selectedBusiness = businesses.find((b) => b.id === selectedId) ?? null;
  // The tiles wait for this business's own history, so they never show another business's numbers.
  // The count belongs to one business; until this business's count is in, the tile says it is loading.
  const alertsStatus = alertCount.for === selectedId ? alertCount.status : "loading";
  const stats = useMemo(() => {
    if (!selectedBusiness || historyFor !== selectedBusiness.id || detailLoading) return null;
    return { now, data: overviewStats({ business: selectedBusiness, history, alertsCount: alertCount.count, alertsStatus, cronSchedule, now }) };
  }, [selectedBusiness, historyFor, detailLoading, history, alertCount, alertsStatus, cronSchedule, now]);
  // When the daily check runs next: never-checked businesses say "Waiting for the first check" with this time.
  const nextCheckAt = nextDailyRun(cronSchedule, now);
  const realCategories = categories.filter((c) => !demoCategories.includes(c));
  const firstRun = categoriesLoaded && realCategories.length === 0;
  // Until the list has loaded, "pick a business" would be wrong: nothing could be picked yet.
  const listPending = !categoriesError && (!categoriesLoaded || businessesLoading || (activeCategory !== null && businessesFor !== activeCategory));
  // Sample data has no real "last checked", so it never counts toward the stale-data banner.
  const staleDays = businessesLoading ? null : staleDaysAgo(businesses.filter((b) => !b.isDemo));

  return (
    <>
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link href="/" className="dash-brand">
            <BrandMark />
            DukanDarpan
          </Link>
          <div className="dash-header-actions">
            <a
              href="#add-search"
              className="btn dash-add-btn"
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                goToSection("add-search");
              }}
            >
              Add<span className="dash-cta-rest"> a search</span>
            </a>
            <Link href="/" className="btn btn-subtle">
              Home
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <SectionNav />

      <main className="page dash-page">
        <section id="overview" className="dash-section" tabIndex={-1} aria-labelledby="overview-title">
          <h1 className="section-title" id="overview-title">
            Overview
          </h1>
          <p className="page-subtitle">See where your shop shows up on Google Maps</p>

          {staleDays !== null && <div className="stale-banner">Last checked {staleDays} days ago</div>}

          {categoriesError && <div className="error-banner">Couldn't load categories: {categoriesError}</div>}

          {firstRun && (
            <div className="card first-run">
              <h2 className="first-run-title">{categories.length === 0 ? "Nothing tracked yet" : "Only sample data so far"}</h2>
              <p className="first-run-text">
                Add a search, such as &ldquo;sweet shop in Rohtak&rdquo;, and the shops you want to follow. The daily check finds where each one
                ranks on Google Maps and the results show up here.
                {demoCategories.length > 0 && " Until then, the Demo tab shows what it looks like with a month of sample data."}
              </p>
              <div className="first-run-actions">
                <a
                  href="#add-search"
                  className="btn dash-add-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    goToSection("add-search");
                  }}
                >
                  Add a search
                </a>
              </div>
            </div>
          )}

          {categories.length > 0 && (
            <div
              className="tabs"
              role="group"
              aria-label="Category"
              ref={tabsRef}
              // a tab reached by keyboard is scrolled fully into view (the row only, never the page)
              onFocus={(e) => e.target.closest(".tab")?.scrollIntoView({ block: "nearest", inline: "nearest" })}
            >
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`tab ${cat === activeCategory ? "active" : ""}`}
                  aria-pressed={cat === activeCategory}
                  onClick={() => selectCategory(cat)}
                >
                  {cat}
                  {demoCategories.includes(cat) && <span className="tab-chip">Demo</span>}
                </button>
              ))}
            </div>
          )}

          {(categories.length > 0 || !categoriesLoaded) && (
            <div className="card">
              <div className="alerts-header">
                <h3 className="card-title">
                  Tracked businesses
                  {demoCategories.includes(activeCategory) && <DemoBadge />}
                </h3>
                {selectedBusiness &&
                  (selectedBusiness.isDemo ? (
                    <p className="note run-check-note">Sample data. Live checks are turned off for this business.</p>
                  ) : (
                    <RunCheckButton key={selectedBusiness.id} business={selectedBusiness} onChecked={handleChecked} />
                  ))}
              </div>
              {selectedBusiness && !selectedBusiness.isDemo && ownerKeyFor(ownerKeys, selectedBusiness.queryId) && (
                <div className="manage-row" role="group" aria-label={`Manage the search "${selectedBusiness.queryText}"`}>
                  <span className="note manage-note">You added &ldquo;{selectedBusiness.queryText}&rdquo; in this browser.</span>
                  <button type="button" className="btn btn-subtle" onClick={() => setEditing(true)} disabled={managing}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-subtle" onClick={() => stopTracking(selectedBusiness)} disabled={managing}>
                    Stop tracking
                  </button>
                </div>
              )}
              {editing && selectedBusiness && (
                <EditSearchModal
                  business={selectedBusiness}
                  ownerKey={ownerKeyFor(ownerKeys, selectedBusiness.queryId)}
                  onClose={() => setEditing(false)}
                  onSaved={handleEdited}
                />
              )}
              {businessesError && <div className="error-banner">{businessesError}</div>}
              {businessesLoading || (!categoriesLoaded && !categoriesError) ? (
                <TableSkeleton />
              ) : (
                <BusinessTable businesses={businesses} selectedId={selectedId} onSelect={selectBusiness} nextCheckAt={nextCheckAt} />
              )}
            </div>
          )}

          {selectedBusiness && (
            <div className="dash-stack">
              {stats ? <OverviewStrip business={selectedBusiness} stats={stats.data} now={stats.now} /> : <TilesSkeleton />}
              <ShareOfVoice
                business={selectedBusiness}
                action={
                  <div className="card-actions">
                    <ViewRawButton business={selectedBusiness} />
                    <WhatsAppShare business={selectedBusiness} competitors={competitors} insight={insightText} />
                  </div>
                }
              />
              <div className="card" id="rank-history-card">
                <div className="alerts-header">
                  <h3 className="card-title">Rank history — {selectedBusiness.name}</h3>
                  <div className="card-actions">
                    <div className="segmented" role="group" aria-label="Chart range">
                      {RANGES.map((r) => (
                        <button key={r.value} type="button" className="segmented-option" aria-pressed={range === r.value} onClick={() => changeRange(r.value)}>
                          {r.label}
                        </button>
                      ))}
                    </div>
                    <a className="btn btn-subtle" href={`/api/businesses/${selectedBusiness.id}/history.csv?range=${range}`} download>
                      Download CSV
                    </a>
                  </div>
                </div>
                {detailLoading ? (
                  <ChartSkeleton />
                ) : (
                  <RankChart history={filterHistory(history, range)} businessName={selectedBusiness.name} highlightAt={highlightAt} isDemo={selectedBusiness.isDemo} nextCheckAt={nextCheckAt} />
                )}
              </div>
            </div>
          )}
        </section>

        <section id="competitors" className="dash-section" tabIndex={-1} aria-labelledby="competitors-title">
          <h2 className="section-title" id="competitors-title">
            Competitors
          </h2>
          {selectedBusiness ? (
            <div className="dash-stack">
              <div className="card">
                <h3 className="card-title">Ranking above {selectedBusiness.name}</h3>
                {detailLoading ? <ListSkeleton label="Loading the competitors" /> : <CompetitorPanel data={competitors} business={selectedBusiness} />}
              </div>
              <InsightCard businessId={selectedBusiness.id} onInsightChange={setInsightText} />
            </div>
          ) : listPending ? (
            <div className="card">
              <ListSkeleton label="Loading the competitors" />
            </div>
          ) : (
            <p className="note section-note">
              {categories.length === 0 ? "This fills in once a search is added and checked." : "Pick a business in the Overview to see who ranks above it."}
            </p>
          )}
        </section>

        <section id="local-grid" className="dash-section" tabIndex={-1} aria-labelledby="local-grid-title">
          <h2 className="section-title" id="local-grid-title">
            Local grid
          </h2>
          {selectedBusiness ? (
            <GeoGridCard key={selectedBusiness.id} business={selectedBusiness} />
          ) : listPending ? (
            <div className="card">
              <GridSkeleton />
            </div>
          ) : (
            <p className="note section-note">
              {categories.length === 0 ? "This fills in once a search is added and checked." : "Pick a business in the Overview to see its rank around the area."}
            </p>
          )}
        </section>

        <section id="alerts" className="dash-section" tabIndex={-1} aria-labelledby="alerts-title">
          <h2 className="section-title" id="alerts-title">
            Alerts
          </h2>
          <AlertsPanel business={selectedBusiness} category={activeCategory} onSelectAlert={handleAlertClick} refreshKey={alertsRefreshKey} />
        </section>

        <section id="add-search" className="dash-section" tabIndex={-1} aria-labelledby="add-search-title">
          <h2 className="section-title" id="add-search-title">
            Add a search
          </h2>
          <AddQueryForm onAdded={handleQueryAdded} ownerKeys={ownerKeys} onResume={resumeSearch} />
          <StoppedSearches ownerKeys={ownerKeys} refreshKey={stoppedKey} onResume={resumeSearch} busyId={resumingId} />
        </section>
      </main>
    </>
  );
}
