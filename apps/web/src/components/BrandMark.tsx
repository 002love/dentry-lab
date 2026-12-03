/**
 * Static 3×3 graduated halftone dot matrix glyph — the authentic
 * signature of dentry/lab without glow or container chrome.
 */
export function BrandMark({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="3" cy="3" r="0.85" fill="currentColor" fillOpacity="0.32" />
      <circle cx="8" cy="3" r="1.15" fill="currentColor" fillOpacity="0.52" />
      <circle cx="13" cy="3" r="0.85" fill="currentColor" fillOpacity="0.32" />

      <circle cx="3" cy="8" r="1.15" fill="currentColor" fillOpacity="0.55" />
      <circle cx="8" cy="8" r="1.75" fill="currentColor" />
      <circle cx="13" cy="8" r="1.15" fill="currentColor" fillOpacity="0.55" />

      <circle cx="3" cy="13" r="1.35" fill="currentColor" fillOpacity="0.78" />
      <circle cx="8" cy="13" r="1.75" fill="currentColor" />
      <circle cx="13" cy="13" r="1.35" fill="currentColor" fillOpacity="0.78" />
    </svg>
  );
}
