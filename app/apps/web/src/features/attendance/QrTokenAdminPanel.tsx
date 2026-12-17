import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, RefreshCw } from "lucide-react";
import { useState } from "react";
import { ConfirmBody, ErrorBanner } from "../../components/FormBits";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { createQrToken, deactivateQrToken, listQrTokens, type AttendanceQrToken } from "../../lib/api/attendance";
import { KioskQrModal, useQrDataUrl } from "./KioskQrModal";

/** Admin-managed QR tokens — one per location/kiosk. Each renders as a scannable QR (print / download), and can be rotated. */
export function QrTokenAdminPanel() {
  const queryClient = useQueryClient();
  const tokens = useQuery({ queryKey: ["attendance-qr-tokens"], queryFn: listQrTokens });
  const [label, setLabel] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const [rotating, setRotating] = useState<AttendanceQrToken | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["attendance-qr-tokens"] });
  const createMutation = useMutation({
    mutationFn: () => createQrToken(label.trim()),
    onSuccess: (created) => {
      setLabel("");
      void invalidate();
      setViewing(created.id);
    },
  });
  const deactivateMutation = useMutation({ mutationFn: (id: string) => deactivateQrToken(id), onSuccess: invalidate });
  /** Rotation = issue a fresh token with the same label, then retire the old one (printed copies of the old QR stop working). */
  const rotateMutation = useMutation({
    mutationFn: async (old: AttendanceQrToken) => {
      const fresh = await createQrToken(old.label);
      await deactivateQrToken(old.id);
      return fresh;
    },
    onSuccess: (fresh) => {
      setRotating(null);
      void invalidate();
      setViewing(fresh.id);
    },
    onError: () => void invalidate(),
  });

  const all = tokens.data ?? [];
  const visible = all.filter((t) => t.isActive || showInactive);
  const viewingToken = all.find((t) => t.id === viewing);

  return (
    <Card
      title="QR Attendance Kiosks"
      action={
        all.some((t) => !t.isActive) ? (
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive
          </label>
        ) : undefined
      }
    >
      <ErrorBanner error={createMutation.error ?? deactivateMutation.error} />
      <form
        className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <input
          required
          maxLength={120}
          aria-label="Kiosk label"
          placeholder="Kiosk label (e.g. Main Gate)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="input min-w-48 flex-1"
        />
        <button
          type="submit"
          disabled={!label.trim() || createMutation.isPending}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {createMutation.isPending ? "Creating…" : "Create QR Kiosk"}
        </button>
      </form>

      {tokens.isLoading && <p className="text-sm text-ink-faint">Loading kiosks…</p>}
      {tokens.isError && <ErrorBanner error={tokens.error} fallback="Could not load QR kiosks." />}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((t) => (
          <KioskCard
            key={t.id}
            token={t}
            onView={() => setViewing(t.id)}
            onRotate={() => setRotating(t)}
            onDeactivate={() => deactivateMutation.mutate(t.id)}
            busy={deactivateMutation.isPending}
          />
        ))}
      </ul>
      {tokens.data?.length === 0 && <p className="text-sm text-ink-faint">No QR kiosks configured yet. Create one above, then print its QR for the entrance.</p>}
      {tokens.data && tokens.data.length > 0 && visible.length === 0 && <p className="text-sm text-ink-faint">All kiosks are inactive. Tick “Show inactive” to see them.</p>}

      {viewingToken && <KioskQrModal token={viewingToken} onClose={() => setViewing(null)} />}
      {rotating && (
        <Modal title="Rotate kiosk QR" onClose={() => setRotating(null)}>
          <ConfirmBody
            confirmLabel="Rotate QR"
            busy={rotateMutation.isPending}
            error={rotateMutation.error}
            onCancel={() => setRotating(null)}
            onConfirm={() => rotateMutation.mutate(rotating)}
            message={
              <>
                Issue a new QR for <strong>{rotating.label}</strong> and deactivate the current one? Any printed or displayed copy of the old QR stops working
                immediately — reprint the new one.
              </>
            }
          />
        </Modal>
      )}
    </Card>
  );
}

function KioskCard({
  token,
  onView,
  onRotate,
  onDeactivate,
  busy,
}: {
  token: AttendanceQrToken;
  onView: () => void;
  onRotate: () => void;
  onDeactivate: () => void;
  busy: boolean;
}) {
  const { url } = useQrDataUrl(token.token, 160);
  return (
    <li className={`flex gap-3 rounded-lg border border-border p-3 ${token.isActive ? "" : "opacity-70"}`}>
      <button type="button" onClick={onView} aria-label={`View QR for ${token.label}`} className="h-24 w-24 shrink-0 rounded-lg border border-border bg-white">
        {url ? <img src={url} alt="" className="h-full w-full object-contain p-1" /> : <QrCode className="mx-auto h-8 w-8 text-ink-faint" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{token.label}</p>
        <Badge tone={token.isActive ? "positive" : "neutral"}>{token.isActive ? "Active" : "Inactive"}</Badge>
        <p className="mt-1 text-xs text-ink-faint">Created {new Date(token.createdAt).toLocaleDateString("en-IN")}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={onView} className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-canvas">
            View / Print
          </button>
          {token.isActive && (
            <>
              <button type="button" onClick={onRotate} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-canvas">
                <RefreshCw className="h-3 w-3" /> Rotate
              </button>
              <button type="button" disabled={busy} onClick={onDeactivate} className="rounded-lg border border-border px-2 py-1 text-xs text-negative hover:bg-negative-soft disabled:opacity-50">
                Deactivate
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
