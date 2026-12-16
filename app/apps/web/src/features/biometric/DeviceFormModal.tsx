import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Modal } from "../../components/ui/Modal";
import {
  createBiometricDevice,
  updateBiometricDevice,
  type BiometricDevice,
  type BiometricDirection,
  type BiometricVendor,
} from "../../lib/api/biometric";
import { listGeofences } from "../../lib/api/geofence";
import { ApiError } from "../../lib/api/http";
import type { SecretReveal } from "./SecretRevealPanel";

const DIRECTION_HELP: Record<BiometricDirection, string> = {
  Auto: "Auto — alternates In / Out for each employee through the day (first scan = In). Best for a single door.",
  In: "In — every scan is an arrival. Use for an entry-only terminal.",
  Out: "Out — every scan is a departure. Use for an exit-only terminal.",
};

/** Register a new device (no `device`) or edit an existing one. Vendor and serial are fixed once registered (the API does not allow changing them). */
export function DeviceFormModal({
  device,
  onClose,
  onRegistered,
}: {
  device?: BiometricDevice;
  onClose: () => void;
  onRegistered?: (reveal: SecretReveal) => void;
}) {
  const queryClient = useQueryClient();
  const fences = useQuery({ queryKey: ["geofences"], queryFn: listGeofences });
  const [name, setName] = useState(device?.name ?? "");
  const [vendor, setVendor] = useState<BiometricVendor>(device?.vendor ?? "Hikvision");
  const [serialNumber, setSerialNumber] = useState(device?.serialNumber ?? "");
  const [geoFenceId, setGeoFenceId] = useState(device?.geoFenceId ?? "");
  const [direction, setDirection] = useState<BiometricDirection>(device?.defaultDirection ?? "Auto");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: async () => {
      if (device) {
        await updateBiometricDevice(device.id, { name: name.trim(), geoFenceId: geoFenceId || null, defaultDirection: direction });
        return null;
      }
      return createBiometricDevice({
        name: name.trim(),
        vendor,
        serialNumber: serialNumber.trim() || undefined,
        geoFenceId: geoFenceId || undefined,
        defaultDirection: direction,
      });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["biometric-devices"] });
      if (result) onRegistered?.({ deviceName: result.device.name, kind: "created", secret: result.secret, ingestUrl: result.ingestUrl });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.payload.fieldErrors) {
        setFieldErrors(Object.fromEntries(err.payload.fieldErrors.map((f) => [f.field, f.message])));
      }
    },
  });

  const generalError =
    mutation.error instanceof ApiError && !mutation.error.payload.fieldErrors?.length ? mutation.error.message : null;

  return (
    <Modal title={device ? `Edit device — ${device.name}` : "Register Biometric Device"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setFieldErrors({});
          mutation.mutate();
        }}
      >
        {generalError && <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">{generalError}</p>}

        <Field label="Device name" error={fieldErrors.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main Gate DS-K1T" className="input" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Vendor" error={fieldErrors.vendor}>
            <select value={vendor} disabled={Boolean(device)} onChange={(e) => setVendor(e.target.value as BiometricVendor)} className="input disabled:opacity-60">
              <option value="Hikvision">Hikvision</option>
              <option value="Generic">Generic (JSON)</option>
            </select>
          </Field>
          <Field label="Serial number (optional)" error={fieldErrors.serialNumber}>
            <input
              maxLength={120}
              disabled={Boolean(device)}
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              className="input disabled:opacity-60"
            />
          </Field>
        </div>

        <Field label="Office / work site" error={fieldErrors.geoFenceId}>
          <select value={geoFenceId} onChange={(e) => setGeoFenceId(e.target.value)} className="input">
            <option value="">Not linked</option>
            {fences.data?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.isActive ? "" : " (inactive)"}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-ink-faint">The office the terminal is physically in — attached to every punch it records.</span>
        </Field>

        <Field label="Default direction" error={fieldErrors.defaultDirection}>
          <select value={direction} onChange={(e) => setDirection(e.target.value as BiometricDirection)} className="input">
            <option value="Auto">Auto</option>
            <option value="In">In</option>
            <option value="Out">Out</option>
          </select>
          <span className="mt-1 block text-xs text-ink-faint">{DIRECTION_HELP[direction]}</span>
        </Field>

        {!device && (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            After registering you will be shown a secret and the URL to enter on the device — they are displayed only once.
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : device ? "Save Changes" : "Register Device"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-negative">{error}</span>}
    </label>
  );
}
