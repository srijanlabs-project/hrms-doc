import QRCode from "qrcode";
import { Copy, Download, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { SecondaryButton } from "../../components/FormBits";
import { Modal } from "../../components/ui/Modal";
import type { AttendanceQrToken } from "../../lib/api/attendance";

/** Renders `payload` as a QR code PNG data URL (generated locally; nothing is sent to any service). */
export function useQrDataUrl(payload: string, width = 512): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ url: string | null; failed: boolean }>({ url: null, failed: false });
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(payload, { width, margin: 2, errorCorrectionLevel: "M", color: { dark: "#111827", light: "#ffffff" } })
      .then((url) => !cancelled && setState({ url, failed: false }))
      .catch(() => !cancelled && setState({ url: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [payload, width]);
  return state;
}

function safeFileName(label: string): string {
  return label.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "kiosk";
}

/** Print through a hidden iframe built with DOM APIs (the label is set via textContent, never parsed as HTML). */
function printQr(label: string, dataUrl: string): void {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc) return iframe.remove();

  doc.title = `Attendance QR — ${label}`;
  const style = doc.createElement("style");
  style.textContent =
    "body{font-family:Inter,Arial,sans-serif;text-align:center;margin:0;padding:48px;color:#111827}" +
    "h1{font-size:28px;margin:0 0 4px}p{margin:0 0 24px;color:#4b5563;font-size:16px}img{width:420px;height:420px}" +
    "@page{margin:16mm}";
  doc.head.appendChild(style);
  const h1 = doc.createElement("h1");
  h1.textContent = label;
  const p = doc.createElement("p");
  p.textContent = "Scan with the Staffsy app to check in";
  const img = doc.createElement("img");
  img.alt = `QR code for ${label}`;
  img.src = dataUrl;
  doc.body.append(h1, p, img);

  const run = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 2000);
  };
  if (img.complete) run();
  else img.onload = run;
}

/** Large, scannable QR for a kiosk token, with print / download / copy. The QR encodes the raw token, which the mobile app and QR check-in accept. */
export function KioskQrModal({ token, onClose }: { token: AttendanceQrToken; onClose: () => void }) {
  const { url, failed } = useQrDataUrl(token.token, 640);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(token.token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable (insecure context); the token is also shown as selectable text.
    }
  }

  return (
    <Modal title={`Kiosk QR — ${token.label}`} onClose={onClose}>
      <div className="space-y-4 text-center">
        {!token.isActive && <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">This kiosk is inactive — scanning its QR will be rejected.</p>}
        <div className="mx-auto flex h-72 w-72 max-w-full items-center justify-center rounded-lg border border-border bg-white">
          {url && <img src={url} alt={`QR code for ${token.label}`} className="h-full w-full object-contain p-2" />}
          {!url && !failed && <span className="text-ink-faint">Generating…</span>}
          {failed && <span className="px-4 text-negative">Could not generate the QR code. Use the token text instead.</span>}
        </div>
        <code className="block break-all rounded bg-canvas px-2 py-1 text-xs text-ink-muted">{token.token}</code>
        <div className="flex flex-wrap justify-center gap-2">
          <SecondaryButton disabled={!url} onClick={() => url && printQr(token.label, url)}>
            <Printer className="mr-1 inline h-3.5 w-3.5" /> Print
          </SecondaryButton>
          {url ? (
            <a
              href={url}
              download={`attendance-qr-${safeFileName(token.label)}.png`}
              className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-canvas"
            >
              <Download className="mr-1 inline h-3.5 w-3.5" /> Download PNG
            </a>
          ) : (
            <SecondaryButton disabled>
              <Download className="mr-1 inline h-3.5 w-3.5" /> Download PNG
            </SecondaryButton>
          )}
          <SecondaryButton onClick={() => void copy()}>
            <Copy className="mr-1 inline h-3.5 w-3.5" /> {copied ? "Copied" : "Copy token"}
          </SecondaryButton>
        </div>
      </div>
    </Modal>
  );
}
