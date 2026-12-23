/**
 * Placeholders shaped like the content that is loading (table rows, a chart, the summary tiles, a list, the grid).
 * They pulse gently, and stand still for visitors who ask for reduced motion (the CSS). Screen readers hear one
 * short "Loading ..." label instead of the shapes.
 */
function Wrap({ label, className = "", children }) {
  return (
    <div className={`skeleton ${className}`} role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const Bar = ({ w = "100%", h = 12, className = "" }) => <span className={`skel ${className}`} style={{ width: w, height: h }} />;

export function TableSkeleton({ rows = 3, label = "Loading the businesses" }) {
  return (
    <Wrap label={label} className="skeleton-table">
      <div className="skel-row skel-head">
        <Bar w="64px" h={9} />
        <Bar w="36px" h={9} />
        <Bar w="48px" h={9} />
        <Bar w="84px" h={9} />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div className="skel-row" key={i}>
          <Bar w={`${46 - i * 8}%`} h={13} />
          <Bar w="28px" h={18} />
          <Bar w="24px" h={13} />
          <Bar w="96px" h={13} />
        </div>
      ))}
    </Wrap>
  );
}

export function ChartSkeleton({ label = "Loading the rank history" }) {
  return (
    <Wrap label={label} className="skeleton-chart">
      <div className="skel-plot">
        {[38, 52, 46, 64, 58, 72, 66, 80].map((h, i) => (
          <span key={i} className="skel skel-col" style={{ height: `${h}%` }} />
        ))}
      </div>
      <Bar w="40%" h={10} />
    </Wrap>
  );
}

export function TilesSkeleton({ label = "Loading the summary" }) {
  return (
    <div className="card stat-card">
      <Wrap label={label} className="stat-strip">
        {Array.from({ length: 5 }, (_, i) => (
          <div className="stat-tile" key={i}>
            <Bar w="55%" h={9} />
            <Bar w="35%" h={26} />
            <Bar w="70%" h={10} />
          </div>
        ))}
      </Wrap>
    </div>
  );
}

export function ListSkeleton({ rows = 3, label = "Loading" }) {
  return (
    <Wrap label={label} className="skeleton-list">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skel-item" key={i}>
          <Bar w="22px" h={13} />
          <span className="skel-lines">
            <Bar w={`${62 - i * 8}%`} h={13} />
            <Bar w="40%" h={10} />
          </span>
        </div>
      ))}
    </Wrap>
  );
}

export function GridSkeleton({ size = 5, label = "Loading the local grid" }) {
  return (
    <Wrap label={label} className="skeleton-grid">
      <div className="geo-grid" style={{ "--geo-size": size, maxWidth: 440 }}>
        {Array.from({ length: size * size }, (_, i) => (
          <span key={i} className="skel skel-cell" />
        ))}
      </div>
    </Wrap>
  );
}

export function LinesSkeleton({ lines = 3, label = "Loading" }) {
  return (
    <Wrap label={label} className="skeleton-lines">
      {Array.from({ length: lines }, (_, i) => (
        <Bar key={i} w={i === lines - 1 ? "55%" : "100%"} h={12} />
      ))}
    </Wrap>
  );
}
