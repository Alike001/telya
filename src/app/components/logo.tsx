export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="currentColor" />
        <path d="M18 20h28M32 20v17a8 8 0 0 0 8 8h4" fill="none" stroke="var(--logo-cut, #fff)" strokeWidth="7" strokeLinecap="round" />
        <circle cx="18" cy="45" r="5" fill="var(--accent)" />
      </svg>
      Telya
    </span>
  );
}
