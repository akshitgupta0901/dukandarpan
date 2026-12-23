import { mapRankBadge } from "../lib/rank-badge.mjs";
import { formatDay, formatDayTime, formatFullDate } from "../lib/format-date.mjs";
import RankNumber from "./RankNumber";
import Icon from "./Icon";

const STALE_MS = 2 * 24 * 60 * 60 * 1000;

function Tile({ label, children, note }) {
  return (
    <div className="stat-tile">
      <dt className="stat-label">{label}</dt>
      <dd className="stat-value">{children}</dd>
      {note && <dd className="stat-note">{note}</dd>}
    </div>
  );
}

// The note under the value gives the reason, so the dash itself is read as "No data", not the reason twice.
const Dash = () => (
  <>
    <span aria-hidden="true">—</span>
    <span className="sr-only">No data</span>
  </>
);

function RankTile({ rank }) {
  if (rank.found === null) {
    return (
      <Tile label="Map rank" note="Waiting for the first check">
        <Dash />
      </Tile>
    );
  }
  return (
    <Tile label="Map rank" note={rank.found ? "At the latest check" : "At the latest check, it wasn't in the top 20"}>
      <RankNumber size="stat" badge={mapRankBadge(rank)} />
    </Tile>
  );
}

function ChangeTile({ change }) {
  const label = "Change, 7 days";
  const { kind, delta, from, to } = change;
  if (kind === "better" || kind === "worse") {
    const up = kind === "better";
    return (
      <Tile label={label} note={`From #${from} to #${to}`}>
        <span className={`stat-trend trend-${up ? "up" : "down"}`}>
          <Icon name={up ? "arrow-up" : "arrow-down"} size={18} />
          <span className="sr-only">{up ? "Up" : "Down"} </span>
          {Math.abs(delta)}
        </span>
      </Tile>
    );
  }
  if (kind === "same") return <Tile label={label} note={`#${to} both times`}>No change</Tile>;
  if (kind === "entered") return <Tile label={label} note={`Now #${to}, not in the top 20 a week earlier`}>New in top 20</Tile>;
  if (kind === "left") return <Tile label={label} note={`Was #${from}`}>Dropped out</Tile>;
  if (kind === "still-out") {
    return (
      <Tile label={label} note="Not in the top 20 either time">
        <Dash />
      </Tile>
    );
  }
  return (
    <Tile label={label} note={change.reason}>
      <Dash />
    </Tile>
  );
}

function BestTile({ best, now }) {
  const label = "Best, 30 days";
  if (best.position === null) {
    return (
      <Tile label={label} note={best.reason}>
        <Dash />
      </Tile>
    );
  }
  // When the data is old (the demo), say which 30 days these are.
  const window = now - best.windowEnd > STALE_MS ? ` · 30 days to ${formatDay(best.windowEnd)}` : "";
  return (
    <Tile label={label} note={<span title={formatFullDate(best.at)}>{`Reached ${formatDay(best.at)}${window}`}</span>}>
      <RankNumber size="stat" badge={mapRankBadge({ found: true, position: best.position })} />
    </Tile>
  );
}

function AlertsTile({ alerts, isDemo, dataEnd }) {
  const label = "Alerts, 7 days";
  // The other tiles follow the (old) sample data; this one counts the last 7 days, so say so for the demo.
  const demoNote = isDemo && dataEnd ? ` · the sample data ends ${formatDay(dataEnd)}` : "";
  if (alerts.count === null) {
    return (
      <Tile label={label} note={alerts.reason}>
        <Dash />
      </Tile>
    );
  }
  return (
    <Tile label={label} note={alerts.atLeast ? "At least this many: older alerts aren't loaded" : `For this business${demoNote}`}>
      <span className="stat-number">
        {alerts.count}
        {alerts.atLeast && "+"}
      </span>
    </Tile>
  );
}

function LastCheckedTile({ lastChecked }) {
  const next = lastChecked.nextAt ? <span title={formatFullDate(lastChecked.nextAt)}>Next daily check {formatDayTime(lastChecked.nextAt)}</span> : null;
  const note = lastChecked.isDemo ? "Sample data, never checked live" : next;
  return (
    <Tile label="Last checked" note={note}>
      {lastChecked.at ? (
        <span className="stat-date" title={formatFullDate(lastChecked.at)}>
          {formatDayTime(lastChecked.at)}
        </span>
      ) : (
        <span className="stat-date">Not yet</span>
      )}
    </Tile>
  );
}

/** The Overview's row of summary tiles for the selected business. `stats` comes from lib/overview-stats.mjs. */
export default function OverviewStrip({ business, stats, now }) {
  return (
    <div className="card stat-card">
      <h3 className="sr-only">Summary for {business.name}</h3>
      <dl className="stat-strip">
        <RankTile rank={stats.rank} />
        <ChangeTile change={stats.change} />
        <BestTile best={stats.best} now={now} />
        <AlertsTile alerts={stats.alerts} isDemo={stats.lastChecked.isDemo} dataEnd={stats.lastChecked.at} />
        <LastCheckedTile lastChecked={stats.lastChecked} />
      </dl>
    </div>
  );
}
