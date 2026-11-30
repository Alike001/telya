import { journeyStops, stopsReached } from "../../domain/pending-payment";

/** One payment drawn as a line. A stop is filled only when a stored stage proves it. */
export function Journey({ source, destination, status, compact = false }: {
  readonly source: "stellar" | "base";
  readonly destination: "stellar" | "base";
  readonly status: string;
  readonly compact?: boolean;
}) {
  const stops = journeyStops(source, destination);
  const reached = status === "failed" ? 0 : stopsReached(status, source === destination);
  const moving = !["completed", "failed", "awaiting_confirmation"].includes(status);
  return (
    <ol className={`journey ${compact ? "compact" : ""} ${status}`}
      aria-label={status === "failed" ? "This payment failed" : `${reached} of ${stops.length} stops reached`}>
      {stops.map((stop, index) => (
        <li key={stop.label} data-line={stop.line} className={index < reached ? "passed" : index === reached && moving ? "next" : ""}>
          <span className="stop" aria-hidden="true" /><span className="stop-name">{stop.label}</span>
        </li>
      ))}
    </ol>
  );
}
