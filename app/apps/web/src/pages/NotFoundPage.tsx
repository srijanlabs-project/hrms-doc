import { Link } from "react-router-dom";

/** Catch-all inside the shell: an unknown URL shows a clear message instead of a blank page. */
export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md rounded-(--radius-card) border border-border bg-surface p-8 text-center shadow-(--shadow-card)">
      <p className="text-4xl font-bold text-primary">404</p>
      <h1 className="mt-2 text-lg font-semibold">Page not found</h1>
      <p className="mt-1 text-ink-muted">That page doesn't exist or has moved.</p>
      <Link to="/home" className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover">
        Go to Home
      </Link>
    </div>
  );
}
