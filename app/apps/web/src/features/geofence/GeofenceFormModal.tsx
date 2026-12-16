import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, LocateFixed } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Modal } from "../../components/ui/Modal";
import { createGeofence, updateGeofence, type GeoFence } from "../../lib/api/geofence";
import { ApiError } from "../../lib/api/http";
import { formatMeters, MAX_RADIUS, MIN_RADIUS, osmUrl } from "./geofence-util";

/** Create (no `fence`) or edit a work site. Admins standing at the office can drop the pin with the browser's geolocation. */
export function GeofenceFormModal({ fence, onClose }: { fence?: GeoFence; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(fence?.name ?? "");
  const [latitude, setLatitude] = useState(fence ? String(fence.latitude) : "");
  const [longitude, setLongitude] = useState(fence ? String(fence.longitude) : "");
  const [radius, setRadius] = useState(fence ? String(fence.radiusMeters) : "150");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [geoState, setGeoState] = useState<{ busy: boolean; message?: string; tone?: "info" | "warning" | "error" }>({ busy: false });

  const lat = Number(latitude);
  const lon = Number(longitude);
  const rad = Number(radius);
  const latValid = latitude.trim() !== "" && Number.isFinite(lat) && lat >= -90 && lat <= 90;
  const lonValid = longitude.trim() !== "" && Number.isFinite(lon) && lon >= -180 && lon <= 180;
  const radValid = radius.trim() !== "" && Number.isInteger(rad) && rad >= MIN_RADIUS && rad <= MAX_RADIUS;
  const canSubmit = name.trim().length > 0 && latValid && lonValid && radValid;

  const mutation = useMutation({
    mutationFn: () => {
      const input = { name: name.trim(), latitude: lat, longitude: lon, radiusMeters: rad };
      return fence ? updateGeofence(fence.id, input) : createGeofence(input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["geofences"] });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.payload.fieldErrors) {
        setFieldErrors(Object.fromEntries(err.payload.fieldErrors.map((f) => [f.field, f.message])));
      }
    },
  });

  function locateMe() {
    if (!("geolocation" in navigator)) {
      setGeoState({ busy: false, tone: "error", message: "This browser does not support geolocation. Enter the coordinates manually." });
      return;
    }
    setGeoState({ busy: true });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy);
        setGeoState({
          busy: false,
          tone: accuracy > 100 ? "warning" : "info",
          message:
            accuracy > 100
              ? `Location set, but accuracy is only ±${accuracy} m (a desktop browser usually locates by Wi-Fi/IP). Verify the pin on the map, or enter coordinates from a phone.`
              : `Location set (accuracy ±${accuracy} m).`,
        });
      },
      (err) => {
        const reason =
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Allow it in the browser's site settings, or enter the coordinates manually."
            : err.code === err.TIMEOUT
              ? "Timed out waiting for a location fix. Try again."
              : "Could not determine your location. Enter the coordinates manually.";
        setGeoState({ busy: false, tone: "error", message: reason });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  const generalError =
    mutation.error instanceof ApiError && !mutation.error.payload.fieldErrors?.length ? mutation.error.message : null;

  return (
    <Modal title={fence ? `Edit site — ${fence.name}` : "Add Work Site"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setFieldErrors({});
          mutation.mutate();
        }}
      >
        {generalError && <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">{generalError}</p>}

        <Field label="Site name" error={fieldErrors.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bengaluru HQ" className="input" />
        </Field>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Location</span>
            <button
              type="button"
              onClick={locateMe}
              disabled={geoState.busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-soft disabled:opacity-60"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {geoState.busy ? "Locating…" : "Use my current location"}
            </button>
          </div>
          {geoState.message && (
            <p
              className={`mb-2 rounded-lg px-3 py-2 text-xs ${
                geoState.tone === "error"
                  ? "bg-negative-soft text-negative"
                  : geoState.tone === "warning"
                    ? "bg-warning-soft text-warning"
                    : "bg-info-soft text-info"
              }`}
            >
              {geoState.message}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude" error={fieldErrors.latitude ?? (latitude && !latValid ? "Must be between -90 and 90." : undefined)}>
              <input required inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="12.971600" className="input" />
            </Field>
            <Field label="Longitude" error={fieldErrors.longitude ?? (longitude && !lonValid ? "Must be between -180 and 180." : undefined)}>
              <input required inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="77.594600" className="input" />
            </Field>
          </div>
        </div>

        <Field
          label={`Radius (metres, ${MIN_RADIUS}–${MAX_RADIUS})`}
          error={fieldErrors.radiusMeters ?? (radius && !radValid ? `Whole number between ${MIN_RADIUS} and ${MAX_RADIUS}.` : undefined)}
        >
          <input
            required
            type="number"
            min={MIN_RADIUS}
            max={MAX_RADIUS}
            step={1}
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            className="input"
          />
        </Field>
        <input
          type="range"
          aria-label="Radius"
          min={MIN_RADIUS}
          max={MAX_RADIUS}
          step={10}
          value={radValid ? rad : MIN_RADIUS}
          onChange={(e) => setRadius(e.target.value)}
          className="w-full accent-primary"
        />

        <RadiusPreview radiusMeters={radValid ? rad : null} latitude={latValid ? lat : null} longitude={lonValid ? lon : null} />

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : fence ? "Save Changes" : "Create Site"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Schematic of the allowed zone (not a map): the pin, the radius ring, and a link to verify the spot on OpenStreetMap. */
function RadiusPreview({ radiusMeters, latitude, longitude }: { radiusMeters: number | null; latitude: number | null; longitude: number | null }) {
  // Ring radius is scaled logarithmically so 20 m and 5 km are both visible in the same box.
  const ringPx = radiusMeters
    ? 14 + (Math.log(radiusMeters / MIN_RADIUS) / Math.log(MAX_RADIUS / MIN_RADIUS)) * 46
    : 14;
  return (
    <div className="flex items-center gap-4 rounded-lg border border-border bg-canvas p-3">
      <svg viewBox="0 0 140 140" className="h-28 w-28 shrink-0" role="img" aria-label="Radius preview">
        <rect x="1" y="1" width="138" height="138" rx="10" className="fill-surface stroke-border" />
        <circle cx="70" cy="70" r={ringPx} className="fill-primary-soft stroke-primary" strokeWidth="1.5" strokeDasharray="4 3" />
        <line x1="70" y1="70" x2={70 + ringPx} y2="70" className="stroke-primary" strokeWidth="1" />
        <circle cx="70" cy="70" r="3.5" className="fill-primary" />
        <text x="70" y="132" textAnchor="middle" className="fill-ink-muted" fontSize="9">
          not to scale
        </text>
      </svg>
      <div className="space-y-1 text-xs text-ink-muted">
        {radiusMeters ? (
          <p>
            Employees can punch within <span className="font-semibold text-ink">{formatMeters(radiusMeters)}</span> of the pin — a zone about{" "}
            <span className="font-semibold text-ink">{formatMeters(radiusMeters * 2)}</span> across.
          </p>
        ) : (
          <p>Enter a radius to preview the allowed zone.</p>
        )}
        {latitude !== null && longitude !== null ? (
          <a
            href={osmUrl(latitude, longitude, radiusMeters ?? 150)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            Verify this location on OpenStreetMap <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <p className="text-ink-faint">Set the latitude/longitude to get a map link.</p>
        )}
      </div>
    </div>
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
