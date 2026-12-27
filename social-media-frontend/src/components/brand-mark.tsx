export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-[#0071E3] text-white shadow-[0_4px_14px_-4px_rgba(0,113,227,0.65)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none">
        <circle cx="12" cy="12" r="2.6" fill="currentColor" />
        <circle
          cx="12"
          cy="12"
          r="6.2"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeOpacity="0.88"
        />
        <circle
          cx="12"
          cy="12"
          r="9.8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeOpacity="0.45"
        />
      </svg>
    </span>
  );
}
