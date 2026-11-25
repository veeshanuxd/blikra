/** A quiet viewfinder: corner ticks, one arc, and a short row of dots. */
export function FrameMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M4 24 V4 H24" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M72 4 H92 V24" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M92 72 V92 H72" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M24 92 H4 V72" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M58 18 A 24 24 0 0 1 80 46" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="28" cy="64" r="1.15" fill="currentColor" />
      <circle cx="38" cy="64" r="1.15" fill="currentColor" />
      <circle cx="48" cy="64" r="1.15" fill="currentColor" />
      <path d="M26 78 H50" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}
