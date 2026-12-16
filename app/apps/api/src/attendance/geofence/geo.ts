export type GeofenceMode = "Enforce" | "Warn" | "Off";

export interface FenceShape {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface GeoEvaluationInput {
  mode: GeofenceMode;
  /** True for field/remote staff who may punch anywhere (location is still recorded). */
  exempt: boolean;
  fences: FenceShape[];
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  /** Reported by the Android app from Location.isMock(); the server can't verify it, only act on it. */
  mockLocation?: boolean;
}

export interface GeoEvaluation {
  allowed: boolean;
  /** Human-readable reason when allowed=false (safe to show the employee). */
  rejectionMessage?: string;
  withinFence: boolean | null;
  fenceId: string | null;
  distanceMeters: number | null;
  flags: string[];
}

/** A fix worse than this can't meaningfully place someone inside a site boundary. */
export const MAX_ACCURACY_METERS = 100;
/** Benefit of the doubt at the boundary: min(reported accuracy, this) is subtracted from the distance. */
export const MAX_BOUNDARY_TOLERANCE_METERS = 25;

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres between two WGS84 points. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Decides whether a mobile punch is acceptable. Pure on purpose: location
 * trust is the security-critical part of attendance, so it's the part with
 * exhaustive unit tests. The phone only ever reports coordinates — it is
 * never trusted to say "I'm inside".
 *
 * Enforce → reject anything not provably inside; Warn → accept but flag it
 * for HR review; Off → record only.
 */
export function evaluateGeofence(input: GeoEvaluationInput): GeoEvaluation {
  const flags: string[] = [];
  const hasPoint = typeof input.latitude === "number" && typeof input.longitude === "number";

  let nearest: { fence: FenceShape; distance: number } | null = null;
  if (hasPoint) {
    for (const fence of input.fences) {
      const distance = haversineMeters(input.latitude as number, input.longitude as number, fence.latitude, fence.longitude);
      if (!nearest || distance < nearest.distance) nearest = { fence, distance };
    }
  }

  const base = (extra: Partial<GeoEvaluation>): GeoEvaluation => ({
    allowed: true,
    withinFence: null,
    fenceId: nearest?.fence.id ?? null,
    distanceMeters: nearest ? Math.round(nearest.distance) : null,
    flags,
    ...extra,
  });

  if (input.mode === "Off") return base({});

  if (input.exempt) {
    flags.push("EXEMPT");
    return base({});
  }

  if (input.mockLocation) flags.push("MOCK_LOCATION");
  const lowAccuracy = typeof input.accuracyMeters === "number" && input.accuracyMeters > MAX_ACCURACY_METERS;
  if (lowAccuracy) flags.push("LOW_ACCURACY");

  if (input.fences.length === 0) {
    flags.push("NO_FENCE_CONFIGURED");
    // Nothing to enforce — but a spoofed GPS is still worth rejecting under Enforce.
    if (input.mockLocation && input.mode === "Enforce") {
      return base({ allowed: false, rejectionMessage: "Mock locations are not allowed. Turn off any fake-GPS app and try again." });
    }
    return base({});
  }

  const reject = (message: string) =>
    input.mode === "Enforce" ? base({ allowed: false, rejectionMessage: message, withinFence: false }) : null;

  if (!hasPoint) {
    flags.push("LOCATION_MISSING");
    return reject("Your location is required to punch. Turn on location services and try again.") ?? base({ withinFence: false });
  }
  if (input.mockLocation) {
    return reject("Mock locations are not allowed. Turn off any fake-GPS app and try again.") ?? base({ withinFence: false });
  }
  if (lowAccuracy) {
    return (
      reject(`GPS accuracy is too low (±${Math.round(input.accuracyMeters as number)} m). Move to an open area and try again.`) ??
      base({ withinFence: false })
    );
  }

  const { fence, distance } = nearest as { fence: FenceShape; distance: number };
  const tolerance = Math.min(input.accuracyMeters ?? 0, MAX_BOUNDARY_TOLERANCE_METERS);
  if (distance - tolerance <= fence.radiusMeters) {
    return base({ withinFence: true });
  }

  flags.push("OUTSIDE_FENCE");
  const outsideBy = Math.round(distance - fence.radiusMeters);
  return (
    reject(`You are about ${outsideBy} m outside ${fence.name}. Move closer to the work site to punch.`) ??
    base({ withinFence: false })
  );
}
