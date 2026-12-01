/** The moment that matters: the money crosses to them. Shown only after verified delivery. */
export function Delivered({ name }: { readonly name: string }) {
  const letter = name.replace(/^@|^0x/, "").slice(0, 1).toUpperCase();
  return (
    <div className="delivered" aria-hidden="true">
      <span className="delivered-from">You</span>
      <span className="delivered-line"><i /></span>
      <span className="delivered-to">{letter}
        <svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" /><path d="m8.5 14.4 3.7 3.7 7.4-8" /></svg></span>
      <b /><b /><b /><b /><b /><b /><b /><b />
    </div>
  );
}
