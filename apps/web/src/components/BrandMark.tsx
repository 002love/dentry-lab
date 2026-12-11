/**
 * Dissolve Frame — a live UI surface breaking apart along a diagonal
 * halftone front, representing WebGL2/SVG transitions for live DOM.
 */
export function BrandMark({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M24 12H72C78.6 12 84 17.4 84 24V34L34 84H24C17.4 84 12 78.6 12 72V24C12 17.4 17.4 12 24 12Z" />
      <circle cx="52" cy="78" r="5.2" />
      <circle cx="65" cy="65" r="5.2" />
      <circle cx="78" cy="52" r="5.2" />
      <circle cx="66" cy="80" r="3.8" opacity="0.72" />
      <circle cx="80" cy="66" r="3.8" opacity="0.72" />
      <circle cx="80" cy="80" r="2.8" opacity="0.45" />
    </svg>
  );
}
