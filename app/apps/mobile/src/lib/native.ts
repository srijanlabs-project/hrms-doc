import { Capacitor, registerPlugin } from "@capacitor/core";

export interface NativeLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  /** Android Location.isMock() / isFromMockProvider() — true when a fake-GPS app is feeding the fix. */
  isMock: boolean;
  provider: string;
  timestamp: number;
}

/**
 * Implemented in Java at android/app/src/main/java/com/staffsy/hrms/StaffsyNativePlugin.java.
 * Uses only AOSP APIs (LocationManager, NotificationManager, WorkManager) —
 * deliberately no Google Play Services / FCM / ML Kit, so the app runs on
 * de-Googled devices and has no Google runtime dependency.
 */
interface StaffsyNativePlugin {
  getLocation(opts?: { timeoutMs?: number }): Promise<NativeLocation>;
  checkLocationPermission(): Promise<{ granted: boolean }>;
  requestLocationPermission(): Promise<{ granted: boolean }>;
  isLocationEnabled(): Promise<{ enabled: boolean }>;
  openLocationSettings(): Promise<void>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  /** Starts (or replaces) the OS-scheduled background poll that raises local notifications. */
  configureBackgroundSync(opts: { baseUrl: string; token: string; since: string; intervalMinutes?: number }): Promise<void>;
  cancelBackgroundSync(): Promise<void>;
  notify(opts: { id?: number; title: string; body: string }): Promise<void>;
}

const Native = registerPlugin<StaffsyNativePlugin>("StaffsyNative");
const isNative = () => Capacitor.isNativePlatform();

export class LocationError extends Error {
  constructor(
    public readonly kind: "denied" | "disabled" | "timeout" | "unavailable",
    message: string,
  ) {
    super(message);
  }
}

function browserLocation(timeoutMs: number): Promise<NativeLocation> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new LocationError("unavailable", "Location isn't available on this device."));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracyMeters: p.coords.accuracy,
          isMock: false,
          provider: "browser",
          timestamp: p.timestamp,
        }),
      (e) =>
        reject(
          e.code === e.PERMISSION_DENIED
            ? new LocationError("denied", "Location permission was denied.")
            : e.code === e.TIMEOUT
              ? new LocationError("timeout", "Couldn't get a GPS fix in time. Try again in an open area.")
              : new LocationError("unavailable", "Couldn't determine your location."),
        ),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}

/** One high-accuracy fix. Throws LocationError with a `kind` the UI turns into a specific fix-it message. */
export async function getCurrentLocation(timeoutMs = 15_000): Promise<NativeLocation> {
  if (!isNative()) return browserLocation(timeoutMs);

  if (!(await Native.checkLocationPermission()).granted) {
    if (!(await Native.requestLocationPermission()).granted) {
      throw new LocationError("denied", "Location permission is needed to punch in. Allow it in Settings.");
    }
  }
  if (!(await Native.isLocationEnabled()).enabled) {
    throw new LocationError("disabled", "Location services are turned off. Turn them on to punch in.");
  }
  try {
    return await Native.getLocation({ timeoutMs });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/timeout/i.test(msg)) throw new LocationError("timeout", "Couldn't get a GPS fix in time. Try again in an open area.");
    throw new LocationError("unavailable", "Couldn't determine your location.");
  }
}

export const openLocationSettings = () => (isNative() ? Native.openLocationSettings() : Promise.resolve());

export async function startBackgroundSync(baseUrl: string, token: string, since: string): Promise<void> {
  if (!isNative()) return;
  await Native.requestNotificationPermission().catch(() => undefined);
  await Native.configureBackgroundSync({ baseUrl, token, since, intervalMinutes: 15 });
}

export async function stopBackgroundSync(): Promise<void> {
  if (isNative()) await Native.cancelBackgroundSync().catch(() => undefined);
}

export async function showLocalNotification(title: string, body: string): Promise<void> {
  if (isNative()) await Native.notify({ title, body }).catch(() => undefined);
}
