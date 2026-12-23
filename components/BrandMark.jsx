/** The DukanDarpan mark (a mirror with a clay highlight), shared by the landing page and the dashboard. */
export default function BrandMark({ size = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.6" ry="9.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9.2 8.6c.9-1.5 2.4-2.3 3.9-2.3" stroke="var(--clay)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
