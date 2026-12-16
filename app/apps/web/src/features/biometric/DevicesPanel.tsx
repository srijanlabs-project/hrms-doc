import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { listBiometricDevices, rotateBiometricDeviceSecret, updateBiometricDevice, type BiometricDevice } from "../../lib/api/biometric";
import { ApiError } from "../../lib/api/http";
import { DeviceFormModal } from "./DeviceFormModal";
import type { SecretReveal } from "./SecretRevealPanel";

/** Registered terminals. Devices are never deleted (events and punches reference them) — deactivate to stop accepting their pushes. */
export function DevicesPanel({ onReveal }: { onReveal: (reveal: SecretReveal) => void }) {
  const queryClient = useQueryClient();
  const devices = useQuery({ queryKey: ["biometric-devices"], queryFn: listBiometricDevices });
  const [registering, setRegistering] = useState(false);
  const [editing, setEditing] = useState<BiometricDevice | null>(null);
  const [rotating, setRotating] = useState<BiometricDevice | null>(null);

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updateBiometricDevice(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["biometric-devices"] }),
  });
  const rotateMutation = useMutation({
    mutationFn: (device: BiometricDevice) => rotateBiometricDeviceSecret(device.id),
    onSuccess: (result, device) => {
      onReveal({ deviceName: device.name, kind: "rotated", secret: result.secret, ingestUrl: result.ingestUrl });
      setRotating(null);
    },
  });

  return (
    <Card
      title="Biometric Devices"
      action={
        <button
          type="button"
          onClick={() => setRegistering(true)}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
        >
          + Register Device
        </button>
      }
    >
      {toggleMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{toggleMutation.error.message}</p>
      )}
      {devices.isError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load devices.</p>}

      {devices.data && devices.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Device</th>
                <th className="px-3 py-2 font-medium">Vendor</th>
                <th className="px-3 py-2 font-medium">Office</th>
                <th className="px-3 py-2 font-medium">Direction</th>
                <th className="px-3 py-2 font-medium">Last event</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {devices.data.map((d) => (
                <tr key={d.id} className={`border-b border-border last:border-0 ${d.isActive ? "" : "text-ink-faint"}`}>
                  <td className="px-3 py-3">
                    <div className="font-medium">{d.name}</div>
                    {d.serialNumber && <div className="font-mono text-xs text-ink-muted">S/N {d.serialNumber}</div>}
                  </td>
                  <td className="px-3 py-3">{d.vendor}</td>
                  <td className="px-3 py-3">{d.geoFence?.name ?? <span className="text-ink-faint">Not linked</span>}</td>
                  <td className="px-3 py-3">{d.defaultDirection}</td>
                  <td className="px-3 py-3">
                    {d.lastEventAt ? (
                      new Date(d.lastEventAt).toLocaleString("en-IN")
                    ) : (
                      <span className="text-warning" title="No events received yet — check the device's HTTP Listening settings.">
                        Never
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={d.isActive}
                        disabled={toggleMutation.isPending}
                        onChange={(e) => toggleMutation.mutate({ id: d.id, isActive: e.target.checked })}
                      />
                      <Badge tone={d.isActive ? "positive" : "neutral"}>{d.isActive ? "Active" : "Inactive"}</Badge>
                    </label>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditing(d)} className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          rotateMutation.reset();
                          setRotating(d);
                        }}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
                      >
                        Rotate secret
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {devices.data?.length === 0 && <p className="text-sm text-ink-faint">No biometric devices registered yet.</p>}

      {registering && <DeviceFormModal onClose={() => setRegistering(false)} onRegistered={onReveal} />}
      {editing && <DeviceFormModal device={editing} onClose={() => setEditing(null)} />}
      {rotating && (
        <Modal title={`Rotate secret — ${rotating.name}`} onClose={() => setRotating(null)}>
          <div className="space-y-3">
            <p>
              This generates a new secret and <span className="font-semibold">immediately invalidates the current one</span>. The terminal will stop
              recording attendance until you enter the new URL on it.
            </p>
            <p className="text-ink-muted">The new secret is shown once, right after you confirm.</p>
            {rotateMutation.error instanceof ApiError && <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">{rotateMutation.error.message}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setRotating(null)} className="rounded-lg border border-border px-4 py-2 font-medium">
                Cancel
              </button>
              <button
                type="button"
                disabled={rotateMutation.isPending}
                onClick={() => rotateMutation.mutate(rotating)}
                className="rounded-lg bg-negative px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                {rotateMutation.isPending ? "Rotating…" : "Rotate secret"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
