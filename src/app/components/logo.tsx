/** Two lines that meet at one stop. */
export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 40 24" aria-hidden="true">
      <path d="M2 5h8c6 0 6 14 12 14" fill="none" stroke="var(--line-stellar)" strokeWidth="5" />
      <path d="M2 19h8c6 0 6 0 12 0" fill="none" stroke="var(--line-base)" strokeWidth="5" />
      <circle cx="29" cy="19" r="5.5" fill="var(--sign)" stroke="currentColor" strokeWidth="4" />
    </svg>
  );
}

export function Logo() {
  return <span className="logo"><LogoMark />telya</span>;
}
