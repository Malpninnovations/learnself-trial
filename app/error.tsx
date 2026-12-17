"use client";

/** Shown when a page fails to load: the student always has a way to retry or go back home. */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap" style={{ paddingTop: 40 }}>
      <div className="panel">
        <h1>This page could not load</h1>
        <p className="note">Check your connection and try again. Your saved work is safe. If it keeps happening, tell your guide.</p>
        <div className="inline" style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button type="button" onClick={() => reset()}>Try again</button>
          <a className="btn" href="/">Back to my home</a>
        </div>
      </div>
    </main>
  );
}
