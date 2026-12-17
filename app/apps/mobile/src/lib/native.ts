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
  /** Android-Keystore-backed (AES-256-GCM) key/value storage. */
  secureSet(opts: { key: string; value: string }): Promise<void>;
  secureGet(opts: { key: string }): Promise<{ value: string | null }>;
  secureRemove(opts: { key: string }): Promise<void>;
  secureRemovePrefix(opts: { prefix: string }): Promise<void>;
  getSecureScreen(): Promise<{ enabled: boolean }>;
  setSecureScreen(opts: { enabled: boolean }): Promise<void>;
  getLockCapability(): Promise<{ available: boolean }>;
  authenticate(opts?: { title?: string; subtitle?: string }): Promise<{ success: boolean; unavailable?: boolean; message?: string }>;
  getDeviceInfo(): Promise<{ deviceModel: string; osVersion: string }>;
  getWifiInfo(): Promise<{ ssid?: string; bssid?: string }>;
  scheduleReminder(opts: { atEpochMs: number; title?: string; body?: string }): Promise<void>;
  cancelReminder(): Promise<void>;
}

const Native = registerPlugin<StaffsyNativePlugin>("StaffsyNative");
export const isNative = () => Capacitor.isNativePlatform();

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
/** Never let a native call that fails to answer (permission sheet dismissed, OEM quirk) freeze the UI. */
function withWatchdog<T>(work: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function getCurrentLocation(timeoutMs = 15_000): Promise<NativeLocation> {
  if (!isNative()) return browserLocation(timeoutMs);
  // Permission prompt + GPS fix get their own allowance on top of the native timeout.
  return withWatchdog(nativeLocation(timeoutMs), timeoutMs + 45_000, () => new LocationError("timeout", "Couldn't get your location in time. Check that location is on and allowed for Staffsy, then try again."));
}

async function nativeLocation(timeoutMs: number): Promise<NativeLocation> {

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


/* ---------------- secure storage (native: Android Keystore; web dev: localStorage) ---------------- */

export async function secureSet(key: string, value: string): Promise<void> {
  if (isNative()) await Native.secureSet({ key, value });
  else localStorage.setItem(`staffsy.secure.${key}`, value);
}

export async function secureGet(key: string): Promise<string | null> {
  if (isNative()) return (await Native.secureGet({ key })).value ?? null;
  return localStorage.getItem(`staffsy.secure.${key}`);
}

export async function secureRemove(key: string): Promise<void> {
  if (isNative()) await Native.secureRemove({ key }).catch(() => undefined);
  else localStorage.removeItem(`staffsy.secure.${key}`);
}

export async function secureRemovePrefix(prefix: string): Promise<void> {
  if (isNative()) {
    await Native.secureRemovePrefix({ prefix }).catch(() => undefined);
    return;
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith(`staffsy.secure.${prefix}`)) localStorage.removeItem(k);
}

/* ---------------- screen privacy + app lock ---------------- */

/** FLAG_SECURE: blocks screenshots / recents thumbnail. Always "off" in a desktop browser. */
export async function getSecureScreen(): Promise<boolean> {
  return isNative() ? (await Native.getSecureScreen()).enabled : false;
}
export const setSecureScreen = (enabled: boolean) => (isNative() ? Native.setSecureScreen({ enabled }) : Promise.resolve());

export async function lockAvailable(): Promise<boolean> {
  return isNative() ? (await Native.getLockCapability()).available : false;
}

/** Biometric / device-PIN prompt. Resolves success:true (with unavailable) when no secure lock screen exists, so users are never locked out. */
export async function authenticateUser(): Promise<{ success: boolean; unavailable?: boolean }> {
  if (!isNative()) return { success: true, unavailable: true };
  try {
    return await Native.authenticate({ title: "Unlock Staffsy", subtitle: "Confirm it's you" });
  } catch {
    return { success: false };
  }
}

export async function getDeviceInfo(): Promise<{ deviceModel?: string; osVersion?: string }> {
  if (!isNative()) return { deviceModel: "Browser", osVersion: navigator.platform };
  return Native.getDeviceInfo().catch(() => ({}));
}

/** Connected Wi-Fi (only when permitted) — corroborates the GPS fix; never required. */
export async function getWifi(): Promise<{ ssid?: string; bssid?: string }> {
  if (!isNative()) return {};
  return Native.getWifiInfo().catch(() => ({}));
}

export const scheduleReminder = (atEpochMs: number, title?: string, body?: string) => (isNative() ? Native.scheduleReminder({ atEpochMs, title, body }).catch(() => undefined) : Promise.resolve());
export const cancelReminder = () => (isNative() ? Native.cancelReminder().catch(() => undefined) : Promise.resolve());
