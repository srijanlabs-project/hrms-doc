import { KeyRound, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "./CopyButton";

export interface SecretReveal {
  deviceName: string;
  kind: "created" | "rotated";
  secret: string;
  /** Path (+ ?key=secret) returned by the API. */
  ingestUrl: string;
}

/** Splits a server origin into the separate fields a Hikvision "HTTP Listening" form asks for. Falls back to the raw text if it isn't a valid URL. */
function parseOrigin(origin: string): { host: string; port: string; protocol: "HTTP" | "HTTPS" } | null {
  try {
    const u = new URL(origin.trim());
    return { host: u.hostname, port: u.port || (u.protocol === "https:" ? "443" : "80"), protocol: u.protocol === "https:" ? "HTTPS" : "HTTP" };
  } catch {
    return null;
  }
}

/**
 * One-time reveal of a device secret. The API stores only a hash, so once this panel is dismissed (or the page is left) the secret can only be
 * replaced by rotating it. Stays on screen until the admin explicitly confirms they have saved it.
 */
export function SecretRevealPanel({ reveal, onDismiss }: { reveal: SecretReveal; onDismiss: () => void }) {
  // The API returns a path; the origin the *device* must reach is the admin's call (the browser's origin is only a sensible default).
  const [origin, setOrigin] = useState(window.location.origin);
  const [saved, setSaved] = useState(false);

  const fullUrl = `${origin.trim().replace(/\/+$/, "")}${reveal.ingestUrl}`;
  const parsed = useMemo(() => parseOrigin(origin), [origin]);
  const isLocal = parsed ? ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.host) : false;

  return (
    <section className="rounded-(--radius-card) border-2 border-warning bg-warning-soft p-5 shadow-(--shadow-raised)" role="alert">
      <header className="mb-3 flex items-start gap-3">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div>
          <h2 className="text-base font-semibold">
            {reveal.kind === "created" ? "Device registered" : "Secret rotated"} — copy the secret now: {reveal.deviceName}
          </h2>
          <p className="text-ink-muted">
            This secret is shown <span className="font-semibold text-ink">only once</span>. Staffsy stores just a hash, so it cannot be shown again — if you
            lose it, rotate the secret to get a new one.
            {reveal.kind === "rotated" && " The previous secret has stopped working: update the device with the new URL below."}
          </p>
        </div>
      </header>

      <div className="space-y-3 rounded-lg bg-surface p-4">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <KeyRound className="h-3.5 w-3.5" /> Device secret
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-sm">{reveal.secret}</code>
            <CopyButton value={reveal.secret} label="Copy secret" />
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">
            Server address the device will call (change this to your public hostname — a device cannot reach "localhost")
          </span>
          <input value={origin} onChange={(e) => setOrigin(e.target.value)} className="input font-mono text-xs" placeholder="https://hrms.example.com" />
        </label>
        {isLocal && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            This address points at this computer. A terminal on your office network cannot reach it — use the server's public domain or LAN IP.
          </p>
        )}

        <div>
          <div className="mb-1 text-xs font-medium text-ink-muted">Full ingest URL</div>
          <div className="flex items-center gap-2">
            <code className="flex-1 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-xs">{fullUrl}</code>
            <CopyButton value={fullUrl} label="Copy URL" />
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-lg bg-surface p-4">
        <h3 className="mb-2 font-semibold">Set up a Hikvision DS-K1T terminal</h3>
        <ol className="list-decimal space-y-1.5 pl-5 text-ink-muted">
          <li>
            Open the terminal's web page (its LAN IP in a browser) and sign in as admin, then go to{" "}
            <span className="font-medium text-ink">Configuration → Network → Advanced Settings → HTTP Listening</span> (wording varies a little by firmware).
          </li>
          <li>
            Enter the details below, or paste the full URL if your firmware has a single URL field:
            {parsed ? (
              <dl className="mt-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 text-ink">
                <Row label="Event Alarm IP / Domain" value={parsed.host} />
                <Row label="URL" value={reveal.ingestUrl} />
                <Row label="Port" value={parsed.port} />
                <Row label="Protocol" value={parsed.protocol} />
              </dl>
            ) : (
              <span className="text-warning"> (enter a valid server address above to split the URL into device fields)</span>
            )}
          </li>
          <li>
            Make sure each person's <span className="font-medium text-ink">Employee ID on the terminal equals their Staffsy employee code</span> (e.g. GLX-0001)
            — otherwise events show up as UnknownEmployee in the event log.
          </li>
          <li>
            Set the terminal's date, time and time zone correctly (NTP is best). Events older than 30 days or ahead of the server clock are rejected.
          </li>
          <li>Save, then have someone scan their face / card. A row should appear in the Event Log below within seconds.</li>
        </ol>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have copied the secret / URL and saved it somewhere safe
        </label>
        <button
          type="button"
          disabled={!saved}
          onClick={onDismiss}
          className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          Done — hide secret
        </button>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="break-all rounded bg-canvas px-2 py-1 font-mono text-xs">{value}</dd>
      <dd>
        <CopyButton value={value} />
      </dd>
    </>
  );
}
