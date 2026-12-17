import Mark from "@/components/Mark";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="solo">
      <div className="inner">
        <a className="brand" href="/"><Mark id="nf" /><span className="bt"><b>LearnSelf <span>Campus</span></b></span></a>
        <h1>This page isn&apos;t here</h1>
        <div className="panel stack">
          <p>The link may be old, the item may have been deleted, or you may not have access to it. Your work is safe.</p>
          <p><a className="btn" href="/">Go to my home page</a></p>
        </div>
      </div>
    </main>
  );
}
