import type { ReactNode } from "react";
import { ApiError } from "../lib/api/http";

/** Label + control + inline field error, matching the geofence/biometric admin forms. */
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-negative">{error}</span>}
    </label>
  );
}

/** Field-level errors from a 422 envelope, keyed by field name. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (error instanceof ApiError && error.payload.fieldErrors) {
    return Object.fromEntries(error.payload.fieldErrors.map((f) => [f.field, f.message]));
  }
  return {};
}

/** Message for an error that is not already shown per-field. */
export function generalErrorOf(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof ApiError) return error.payload.fieldErrors?.length ? null : error.message;
  return "Something went wrong. Please try again.";
}

export function ErrorBanner({ error, fallback }: { error: unknown; fallback?: string }) {
  if (!error) return null;
  const message = error instanceof ApiError ? error.message : (fallback ?? "Something went wrong. Please try again.");
  return (
    <p role="alert" className="mb-3 rounded-lg bg-negative-soft px-3 py-2 text-negative">
      {message}
    </p>
  );
}

export function PrimaryButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60 ${rest.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-canvas disabled:opacity-60 ${rest.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-lg border border-negative px-3 py-2 text-xs font-semibold text-negative hover:bg-negative-soft disabled:opacity-60 ${rest.className ?? ""}`}
    >
      {children}
    </button>
  );
}

/** Underlined tab strip identical to the Geofencing page. */
export function TabStrip<T extends string>({ tabs, value, onChange }: { tabs: readonly T[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-border" role="tablist">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={value === t}
          onClick={() => onChange(t)}
          className={
            value === t
              ? "whitespace-nowrap border-b-2 border-primary px-4 py-2 font-medium text-primary"
              : "whitespace-nowrap px-4 py-2 font-medium text-ink-muted hover:text-ink"
          }
        >
          {t}
        </button>
      ))}
    </div>
  );
}


/** Confirmation dialog body for destructive actions; the caller wraps it in <Modal>. */
export function ConfirmBody({
  message,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  message: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-4">
      <ErrorBanner error={error} />
      <div className="text-ink-muted">{message}</div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 font-medium">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="rounded-lg bg-negative px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </div>
  );
}
