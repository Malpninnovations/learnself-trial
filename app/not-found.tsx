/** Shown for a link that leads nowhere (a deleted project, an old topic link): always a way back. */
export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingTop: 40 }}>
      <div className="panel">
        <h1>Page not found</h1>
        <p className="note">It may have been deleted, or you may not have access to it.</p>
        <p style={{ marginTop: 12 }}><a className="btn" href="/">Back to my home</a></p>
      </div>
    </main>
  );
}
