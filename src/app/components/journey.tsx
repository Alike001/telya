import { journeyStops, stopsReached } from "../../domain/pending-payment";

/** Progress in plain words. A step is ticked only when a stored stage proves it. */
export function Journey({ source, destination, status, compact = false, note, text }: {
  readonly source: "stellar" | "base";
  readonly destination: "stellar" | "base";
  readonly status: string;
  readonly compact?: boolean;
  readonly note?: string;
  readonly text?: string;
}) {
  const stops = journeyStops(source, destination);
  const reached = status === "failed" ? 0 : stopsReached(status, source === destination);
  const waiting = status === "awaiting_confirmation";
  const label = text ?? (status === "failed" ? "Stopped" : reached >= stops.length ? "Delivered"
    : waiting ? "Ready when you are" : stops[reached]?.label ?? "");
  if (compact) {
    return (
      <div className={`progress ${status}`}>
        <div className="progress-bar" role="img" aria-label={`${reached} of ${stops.length} steps done`}>
          {stops.map((stop, index) => <i key={stop.label} className={index < reached ? "done" : index === reached && !waiting && status !== "failed" ? "now" : ""} />)}
        </div>
        <span>{label}{note && reached < stops.length ? `. ${note}` : ""}</span>
      </div>
    );
  }
  return (
    <ol className={`steps-list ${status}`} aria-label={`${reached} of ${stops.length} steps done`}>
      {stops.map((stop, index) => (
        <li key={stop.label} className={index < reached ? "done" : index === reached && !waiting && status !== "failed" ? "now" : ""}>
          <span aria-hidden="true">{index < reached && <svg viewBox="0 0 12 12"><path d="M2.5 6.4 5 8.8l4.6-5.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>{stop.label}
        </li>
      ))}
    </ol>
  );
}
