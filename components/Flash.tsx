/** Shows an error passed back from a form as ?err=… */
export default function Flash({ err }: { err?: string }) {
  return err ? <p className="err" role="alert">{err}</p> : null;
}
