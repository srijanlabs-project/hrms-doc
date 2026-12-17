import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import jsQR from "jsqr";
import { Camera, CheckCircle2, Keyboard } from "lucide-react";
import { ApiError, apiPost } from "@/lib/api/client";
import { getCurrentLocation } from "@/lib/native";
import { getPunchContext } from "@/lib/punchContext";
import { Button, Field, Input, Notice, Sheet, useToast } from "@/ui/kit";

/** Accepts the raw kiosk token, or any URL / "staffsy://" payload that carries it as the last path segment or `token=` param. */
export function extractToken(payload: string): string {
  const text = payload.trim();
  try {
    const url = new URL(text);
    return url.searchParams.get("token") ?? url.pathname.split("/").filter(Boolean).pop() ?? text;
  } catch {
    return text;
  }
}

/**
 * Scans a location kiosk's QR with the camera and checks in. Decoding is
 * done locally in JS (jsQR) — deliberately not Google ML Kit, so the app has
 * no Google dependency and the camera frames never leave the phone.
 */
export function QrScanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const handledRef = useRef(false);

  const submit = async (raw: string) => {
    if (busy || handledRef.current) return;
    handledRef.current = true;
    setBusy(true);
    setError(null);
    try {
      // The scan is recorded as a real punch, so the server applies the same location rules as a phone punch.
      const loc = await getCurrentLocation(8_000).catch(() => null);
      const ctx = await getPunchContext();
      await apiPost("/attendance/qr-check-in", {
        token: extractToken(raw),
        ...(loc ? { latitude: loc.latitude, longitude: loc.longitude, accuracyMeters: loc.accuracyMeters, mockLocation: loc.isMock } : {}),
        ...ctx,
      });
      setDone(true);
      toast.success("Checked in via QR.");
      await qc.invalidateQueries({ queryKey: ["bootstrap"] });
      await qc.invalidateQueries({ queryKey: ["attendance"] });
      setTimeout(onClose, 1200);
    } catch (e) {
      handledRef.current = false;
      setError(e instanceof ApiError ? e.friendly : "Couldn't check in. Try again.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setDone(false);
    setError(null);
    setCamError(null);
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        const video = videoRef.current;
        if (!video || stopped) return;
        video.srcObject = stream;
        await video.play();
        let last = 0;
        const tick = (t: number) => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          if (t - last < 120 || video.readyState < 2 || !ctx) return; // ~8 fps is plenty for QR
          last = t;
          const w = 480;
          const h = Math.round((video.videoHeight / video.videoWidth) * w) || 360;
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(video, 0, 0, w, h);
          const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
          if (code?.data) void submit(code.data);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setCamError("Camera access is needed to scan. You can also type the code below.");
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} title="Scan check-in QR">
      {done ? (
        <div className="flex flex-col items-center gap-2 py-8 text-emerald-600">
          <CheckCircle2 size={56} />
          <p className="text-lg font-semibold">You're checked in</p>
        </div>
      ) : (
        <>
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-slate-900">
            <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
            {!camError && (
              <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(15,23,42,0.45)]" />
            )}
            {camError && (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">
                <div><Camera className="mx-auto mb-2" />{camError}</div>
              </div>
            )}
          </div>
          <p className="text-center text-[13px] text-muted">Point your camera at the QR code displayed at your office.</p>
          {error && <Notice tone="red">{error}</Notice>}
          <Field label="Or enter the code" hint="Printed under the QR code at the kiosk.">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Keyboard size={17} className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400" />
                <Input className="pl-10" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Kiosk code" autoCapitalize="none" />
              </div>
              <Button loading={busy} disabled={manual.trim().length < 8} onClick={() => void submit(manual)}>Go</Button>
            </div>
          </Field>
        </>
      )}
    </Sheet>
  );
}
