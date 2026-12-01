/** Simple marks for the networks and the dollar, so a person recognises them before reading. */
export function StellarLogo() {
  return <svg className="mark" viewBox="0 0 24 24" role="img" aria-label="Stellar"><circle cx="12" cy="12" r="12" fill="#13211b" /><path d="M18.9 7.1 5.1 14.1M18.9 10 5.1 17M6.6 12.1a5.6 5.6 0 0 1 8.3-4.9M17.4 11.9a5.6 5.6 0 0 1-8.3 4.9" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
export function BaseLogo() {
  return <svg className="mark" viewBox="0 0 24 24" role="img" aria-label="Base"><circle cx="12" cy="12" r="12" fill="#0052ff" /><path d="M12 18.6A6.6 6.6 0 1 0 12 5.4a6.6 6.6 0 0 0-6.56 5.85h8.7v1.5h-8.7A6.6 6.6 0 0 0 12 18.6Z" fill="#fff" /></svg>;
}
export function UsdcLogo() {
  return <svg className="mark" viewBox="0 0 24 24" role="img" aria-label="USDC"><circle cx="12" cy="12" r="12" fill="#2775ca" /><path d="M9.6 4.9a7.6 7.6 0 0 0 0 14.2M14.4 4.9a7.6 7.6 0 0 1 0 14.2M14.5 9.6c-.2-1-1.1-1.7-2.5-1.7-1.5 0-2.5.8-2.5 2 0 2.9 5.1 1.2 5.1 4.2 0 1.2-1 2-2.6 2-1.4 0-2.4-.7-2.6-1.8M12 6.4v1.5M12 16.1v1.5" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" /></svg>;
}
export function NetworkLogo({ network }: { readonly network: "stellar" | "base" }) {
  return network === "stellar" ? <StellarLogo /> : <BaseLogo />;
}
