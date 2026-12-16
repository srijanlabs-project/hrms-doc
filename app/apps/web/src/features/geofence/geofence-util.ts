import type { BadgeTone } from "../../components/ui/Badge";
import type { GeofenceMode } from "../../lib/api/geofence";

export const MIN_RADIUS = 20;
export const MAX_RADIUS = 5000;

/** Zoom level that keeps a fence of this radius comfortably in frame on OpenStreetMap. */
function osmZoom(radiusMeters: number): number {
  if (radiusMeters <= 60) return 19;
  if (radiusMeters <= 150) return 18;
  if (radiusMeters <= 300) return 17;
  if (radiusMeters <= 600) return 16;
  if (radiusMeters <= 1200) return 15;
  if (radiusMeters <= 2500) return 14;
  return 13;
}

/** Plain link to openstreetmap.org with a pin — no map SDK, no embed. */
export function osmUrl(latitude: number, longitude: number, radiusMeters = 150): string {
  const lat = latitude.toFixed(6);
  const lon = longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${osmZoom(radiusMeters)}/${lat}/${lon}`;
}

export function formatMeters(meters: number | null | undefined): string {
  if (meters === null || meters === undefined) return "—";
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export function formatCoord(value: number): string {
  return value.toFixed(5);
}

export const MODE_DETAILS: Record<GeofenceMode, { label: string; summary: string; detail: string; tone: BadgeTone }> = {
  Enforce: {
    label: "Enforce",
    summary: "Block punches made outside an allowed work site.",
    detail:
      "A punch from outside every site the employee is allowed at is rejected with an error on their phone. Punches with no location, a spoofed (mock) location or poor GPS accuracy are rejected too. Use this when attendance must be physically on-site.",
    tone: "positive",
  },
  Warn: {
    label: "Warn",
    summary: "Accept off-site punches, but flag them for HR review.",
    detail:
      "Punches outside the fence — or with a mock location, missing location or poor GPS accuracy — are still recorded, but flagged for HR. Nothing is blocked; review them under Punch Review. A good setting while you roll fences out.",
    tone: "warning",
  },
  Off: {
    label: "Off",
    summary: "Do not check location at all.",
    detail:
      "Location is still captured when the phone provides it, but it is never compared against work sites. Choose this to switch geofencing off tenant-wide without deleting any sites.",
    tone: "neutral",
  },
};

export const FLAG_DETAILS: Record<string, { label: string; tone: BadgeTone; hint: string }> = {
  OUTSIDE_FENCE: { label: "Outside site", tone: "negative", hint: "Punched outside every allowed work site." },
  MOCK_LOCATION: { label: "Mock location", tone: "negative", hint: "The phone reported a spoofed / mock GPS location." },
  LOW_ACCURACY: { label: "Low GPS accuracy", tone: "warning", hint: "GPS accuracy was too poor to trust the position." },
  LOCATION_MISSING: { label: "No location", tone: "warning", hint: "The phone did not send a location with this punch." },
  NO_FENCE_CONFIGURED: { label: "No site configured", tone: "info", hint: "No active work site existed, so nothing could be checked." },
  EXEMPT: { label: "Exempt", tone: "neutral", hint: "Employee is exempt from geofencing (field / remote)." },
};

/** Local-date YYYY-MM-DD (the API interprets from/to as local calendar days). */
export function localIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
