import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <h1>This page doesn’t exist</h1>
      <p>Your money hasn’t moved. Only a payment you approve can do that.</p>
      <div><Link className="button" href="/app">Open Telya</Link><Link className="button quiet" href="/docs">Read the docs</Link></div>
    </main>
  );
}
