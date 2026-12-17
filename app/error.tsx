"use client";
import Mark from "@/components/Mark";

/** Shown when a page fails to load. Offers a retry without losing the user's place. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="solo">
      <div className="inner">
        <a className="brand" href="/"><Mark id="er" /><span className="bt"><b>LearnSelf <span>Campus</span></b></span></a>
        <h1>This page didn&apos;t load</h1>
        <div className="panel stack">
          <p className="err" role="alert">Something went wrong while loading. Nothing you submitted was lost.</p>
          <p className="inline"><button type="button" onClick={() => reset()}>Try again</button><a className="btn" href="/" style={{ background: "transparent" }}>Go to my home page</a></p>
        </div>
      </div>
    </main>
  );
}
