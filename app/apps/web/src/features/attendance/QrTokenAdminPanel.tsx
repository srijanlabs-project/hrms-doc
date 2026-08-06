import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { createQrToken, deactivateQrToken, listQrTokens } from "../../lib/api/attendance";
import { ApiError } from "../../lib/api/http";

/** Admin-managed QR tokens — one per location/kiosk, printed/displayed for employees to scan or type in. */
export function QrTokenAdminPanel() {
  const queryClient = useQueryClient();
  const tokens = useQuery({ queryKey: ["attendance-qr-tokens"], queryFn: listQrTokens });
  const [label, setLabel] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["attendance-qr-tokens"] });
  const createMutation = useMutation({
    mutationFn: () => createQrToken(label),
    onSuccess: () => {
      setLabel("");
      invalidate();
    },
  });
  const deactivateMutation = useMutation({ mutationFn: (id: string) => deactivateQrToken(id), onSuccess: invalidate });
  const errorMessage = [createMutation, deactivateMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  return (
    <Card title="QR Attendance Kiosks">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <form
        className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <input
          required
          placeholder="Kiosk label (e.g. Main Gate)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="input flex-1"
        />
        <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
          Create Token
        </button>
      </form>

      <ul className="space-y-2">
        {tokens.data?.map((t) => (
          <li key={t.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
            <span>
              <Badge tone={t.isActive ? "positive" : "neutral"}>{t.isActive ? "Active" : "Inactive"}</Badge> {t.label}
              <code className="ml-2 rounded bg-canvas px-1.5 py-0.5 text-xs text-ink-faint">{t.token}</code>
            </span>
            {t.isActive && (
              <button
                onClick={() => deactivateMutation.mutate(t.id)}
                className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
              >
                Deactivate
              </button>
            )}
          </li>
        ))}
        {tokens.data?.length === 0 && <p className="text-sm text-ink-faint">No QR kiosks configured yet.</p>}
      </ul>
    </Card>
  );
}
