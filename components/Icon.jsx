/**
 * The one icon set for the dashboard and the homepage: small thin-line SVGs (1.5 stroke, currentColor), drawn
 * on a 16 x 16 grid. Icons are decoration (aria-hidden): whatever they mean is always said in text next to them.
 */
const PATHS = {
  "arrow-up": <path d="M8 13V3.5M4 7.5l4-4 4 4" />,
  "arrow-down": <path d="M8 3v9.5M4 8.5l4 4 4-4" />,
  "arrow-right": <path d="M3 8h9.5M8.5 4l4 4-4 4" />,
  check: <path d="M3.5 8.5l3 3 6-7" />,
  cross: <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />,
  "trend-down": <path d="M1.5 4.5l4.5 4.5 3-3 5.5 5.5M10.5 11.5h4v-4" />,
  warning: (
    <>
      <path d="M8 2.2l6.3 11.3H1.7z" />
      <path d="M8 6.5v3.2M8 11.6v.1" />
    </>
  ),
};

export default function Icon({ name, size = 14, className }) {
  const path = PATHS[name];
  if (!path) return null;
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  );
}
