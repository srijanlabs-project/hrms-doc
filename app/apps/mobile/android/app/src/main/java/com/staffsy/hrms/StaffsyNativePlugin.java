package com.staffsy.hrms;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.fragment.app.FragmentActivity;
import androidx.work.OneTimeWorkRequest;
import androidx.work.Data;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Staffsy native bridge (JS side: src/lib/native.ts). Framework APIs only —
 * LocationManager, NotificationManager, WorkManager. No Google Play Services / Firebase / ML Kit.
 */
@CapacitorPlugin(
    name = "StaffsyNative",
    permissions = {
        @Permission(
            alias = StaffsyNativePlugin.ALIAS_LOCATION,
            strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }
        ),
        @Permission(alias = StaffsyNativePlugin.ALIAS_NOTIFICATIONS, strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class StaffsyNativePlugin extends Plugin {

    static final String ALIAS_LOCATION = "location";
    static final String ALIAS_NOTIFICATIONS = "notifications";

    private static final int DEFAULT_TIMEOUT_MS = 12_000;
    private static final int MIN_TIMEOUT_MS = 1_000;
    private static final int MAX_TIMEOUT_MS = 60_000;
    private static final float GOOD_ACCURACY_M = 25f;
    private static final long LAST_KNOWN_MAX_AGE_MS = 60_000L;
    private static final long MIN_INTERVAL_MINUTES = 15L; // WorkManager's periodic minimum

    private final AtomicInteger notifyCounter = new AtomicInteger((int) (System.currentTimeMillis() / 1000L) & 0x3fffffff);
    // Only touched on the main thread.
    private final Set<FixCollector> activeCollectors = new HashSet<>();

    // ---------------------------------------------------------------- permissions

    private boolean hasFineLocation() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private static JSObject granted(boolean value) {
        JSObject ret = new JSObject();
        ret.put("granted", value);
        return ret;
    }

    @PluginMethod
    public void checkLocationPermission(PluginCall call) {
        call.resolve(granted(hasFineLocation()));
    }

    @PluginMethod
    public void requestLocationPermission(PluginCall call) {
        if (hasFineLocation()) {
            call.resolve(granted(true));
            return;
        }
        requestPermissionForAlias(ALIAS_LOCATION, call, "locationPermissionCallback");
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        // Real use needs FINE; an "approximate only" grant (Android 12+) counts as not granted.
        call.resolve(granted(hasFineLocation()));
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (hasNotificationPermission()) {
            call.resolve(granted(true));
            return;
        }
        requestPermissionForAlias(ALIAS_NOTIFICATIONS, call, "notificationPermissionCallback");
    }

    @PermissionCallback
    private void notificationPermissionCallback(PluginCall call) {
        call.resolve(granted(hasNotificationPermission()));
    }

    // ---------------------------------------------------------------- location

    private LocationManager locationManager() {
        return (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
    }

    @PluginMethod
    public void isLocationEnabled(PluginCall call) {
        LocationManager lm = locationManager();
        boolean enabled = false;
        if (lm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                enabled = lm.isLocationEnabled();
            } else {
                enabled = safeProviderEnabled(lm, LocationManager.GPS_PROVIDER) || safeProviderEnabled(lm, LocationManager.NETWORK_PROVIDER);
            }
        }
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't open location settings");
        }
    }

    private static boolean safeProviderEnabled(LocationManager lm, String provider) {
        try {
            return lm.isProviderEnabled(provider);
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    static boolean isMockLocation(Location l) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return l.isMock();
        return l.isFromMockProvider();
    }

    @PluginMethod
    public void getLocation(final PluginCall call) {
        if (!hasFineLocation()) {
            call.reject("Location permission not granted");
            return;
        }
        Integer requested = call.getInt("timeoutMs");
        int t = requested == null ? DEFAULT_TIMEOUT_MS : requested;
        final int timeoutMs = Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, t));

        // LocationManager listeners + timers live on the main looper; keep all collector state there.
        new Handler(Looper.getMainLooper()).post(() -> {
            FixCollector collector = new FixCollector(call, timeoutMs);
            activeCollectors.add(collector);
            collector.start();
        });
    }

    @Override
    protected void handleOnDestroy() {
        new Handler(Looper.getMainLooper()).post(() -> {
            for (FixCollector c : new ArrayList<>(activeCollectors)) c.cancel("Location request cancelled");
            activeCollectors.clear();
        });
    }

    /** Collects fixes from GPS + network until an accurate one arrives or the timeout fires. Main thread only. */
    private final class FixCollector implements LocationListener {
        private final PluginCall call;
        private final int timeoutMs;
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final LocationManager lm = locationManager();
        private final Runnable onTimeout = this::finish;
        private Location best;
        private boolean anyMock;
        private boolean done;

        FixCollector(PluginCall call, int timeoutMs) {
            this.call = call;
            this.timeoutMs = timeoutMs;
        }

        void start() {
            if (lm == null) {
                fail("Location service unavailable");
                return;
            }
            boolean registered = false;
            try {
                for (String provider : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
                    if (!safeProviderEnabled(lm, provider)) continue;
                    lm.requestLocationUpdates(provider, 0L, 0f, this, Looper.getMainLooper());
                    registered = true;
                }
            } catch (SecurityException e) {
                fail("Location permission not granted");
                return;
            } catch (Exception e) {
                if (!registered) {
                    fail("Couldn't start location updates");
                    return;
                }
            }
            if (!registered) {
                fail("Location services are disabled");
                return;
            }
            handler.postDelayed(onTimeout, timeoutMs);
        }

        @Override
        public void onLocationChanged(Location location) {
            if (done || location == null) return;
            if (isMockLocation(location)) anyMock = true;
            if (best == null || accuracyOf(location) < accuracyOf(best)) best = location;
            if (accuracyOf(location) <= GOOD_ACCURACY_M) finish();
        }

        // Explicit no-op implementations: LocationListener's default methods don't exist on API < 30.
        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {}

        @Override
        public void onProviderEnabled(String provider) {}

        @Override
        public void onProviderDisabled(String provider) {}

        private float accuracyOf(Location l) {
            return l.hasAccuracy() ? l.getAccuracy() : Float.MAX_VALUE;
        }

        private void release() {
            done = true;
            handler.removeCallbacksAndMessages(null);
            if (lm != null) {
                try {
                    lm.removeUpdates(this);
                } catch (Exception ignored) {
                    // nothing registered / permission revoked — nothing to leak
                }
            }
            activeCollectors.remove(this);
        }

        void finish() {
            if (done) return;
            release();

            Location result = best;
            if (result == null) {
                result = freshLastKnown();
                if (result != null && isMockLocation(result)) anyMock = true;
            }
            if (result == null) {
                call.reject("Location timeout: no fix within " + timeoutMs + " ms");
                return;
            }
            JSObject ret = new JSObject();
            ret.put("latitude", result.getLatitude());
            ret.put("longitude", result.getLongitude());
            ret.put("accuracyMeters", result.hasAccuracy() ? (double) result.getAccuracy() : 0.0);
            ret.put("isMock", anyMock);
            ret.put("provider", result.getProvider() == null ? "unknown" : result.getProvider());
            ret.put("timestamp", result.getTime());
            call.resolve(ret);
        }

        void cancel(String reason) {
            if (done) return;
            release();
            call.reject(reason);
        }

        private void fail(String message) {
            if (done) return;
            release();
            call.reject(message);
        }

        private Location freshLastKnown() {
            if (lm == null) return null;
            Location pick = null;
            for (String provider : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
                try {
                    Location l = lm.getLastKnownLocation(provider);
                    if (l == null) continue;
                    long ageMs = (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1_000_000L;
                    if (ageMs < 0 || ageMs >= LAST_KNOWN_MAX_AGE_MS) continue;
                    if (pick == null || accuracyOf(l) < accuracyOf(pick)) pick = l;
                } catch (Exception ignored) {
                    // provider missing or permission revoked
                }
            }
            return pick;
        }
    }

    // ---------------------------------------------------------------- notifications

    @PluginMethod
    public void notify(PluginCall call) {
        String title = call.getString("title", "Staffsy");
        String body = call.getString("body", "");
        Integer id = call.getInt("id");
        int notificationId = id != null ? id : notifyCounter.incrementAndGet();
        StaffsyNotifications.post(getContext(), notificationId, title, body);
        call.resolve();
    }

    // ---------------------------------------------------------------- background sync

    @PluginMethod
    public void configureBackgroundSync(PluginCall call) {
        String baseUrl = call.getString("baseUrl", "");
        String token = call.getString("token", "");
        String since = call.getString("since", "");
        if (baseUrl == null || baseUrl.trim().isEmpty() || token == null || token.isEmpty()) {
            call.reject("baseUrl and token are required");
            return;
        }
        Integer requested = call.getInt("intervalMinutes");
        long minutes = Math.max(MIN_INTERVAL_MINUTES, requested == null ? MIN_INTERVAL_MINUTES : requested);

        try {
            SharedPreferences prefs = getContext().getSharedPreferences(SyncWorker.PREFS, Context.MODE_PRIVATE);
            prefs
                .edit()
                .putString(SyncWorker.KEY_BASE_URL, baseUrl.trim())
                .putString(SyncWorker.KEY_SINCE, since == null ? "" : since)
                .apply();

            if (!SecureStore.put(getContext(), SyncWorker.SECURE_TOKEN, token)) {
                call.reject("Couldn't store the session securely");
                return;
            }
            prefs.edit().remove("token").apply();

            StaffsyNotifications.ensureChannel(getContext());

            Constraints constraints = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(SyncWorker.class, minutes, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();
            WorkManager.getInstance(getContext()).enqueueUniquePeriodicWork(SyncWorker.WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, request);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't schedule background sync: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cancelBackgroundSync(PluginCall call) {
        try {
            WorkManager.getInstance(getContext()).cancelUniqueWork(SyncWorker.WORK_NAME);
            getContext().getSharedPreferences(SyncWorker.PREFS, Context.MODE_PRIVATE).edit().clear().apply();
            SecureStore.remove(getContext(), SyncWorker.SECURE_TOKEN);
            WorkManager.getInstance(getContext()).cancelUniqueWork(ReminderWorker.WORK_NAME);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't cancel background sync: " + e.getMessage());
        }
    }

    // ---------------------------------------------------------------- secure storage (Android Keystore, AES-256-GCM)

    @Override
    public void load() {
        // First run of a hardened build: any plaintext token an older build left behind is deleted.
        try {
            getContext().getSharedPreferences(SyncWorker.PREFS, Context.MODE_PRIVATE).edit().remove("token").apply();
        } catch (Exception ignored) {
            // nothing to clean
        }
    }

    @PluginMethod
    public void secureSet(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || key.isEmpty() || value == null) {
            call.reject("key and value are required");
            return;
        }
        if (SecureStore.put(getContext(), key, value)) call.resolve();
        else call.reject("Secure storage unavailable on this device");
    }

    @PluginMethod
    public void secureGet(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("key is required");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("value", SecureStore.get(getContext(), key));
        call.resolve(ret);
    }

    @PluginMethod
    public void secureRemove(PluginCall call) {
        String key = call.getString("key");
        if (key != null && !key.isEmpty()) SecureStore.remove(getContext(), key);
        call.resolve();
    }

    @PluginMethod
    public void secureRemovePrefix(PluginCall call) {
        String prefix = call.getString("prefix");
        if (prefix != null && !prefix.isEmpty()) SecureStore.removePrefix(getContext(), prefix);
        call.resolve();
    }

    // ---------------------------------------------------------------- screen privacy (FLAG_SECURE)

    static final String NATIVE_PREFS = "staffsy_native";
    static final String KEY_SECURE_SCREEN = "secureScreen";

    static boolean secureScreenEnabled(Context ctx) {
        boolean debuggable = (ctx.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        // Default ON in release builds, OFF in debug builds (so developers can take screenshots).
        return ctx.getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SECURE_SCREEN, !debuggable);
    }

    static void applySecureScreen(android.app.Activity activity, boolean enabled) {
        if (enabled) activity.getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    @PluginMethod
    public void getSecureScreen(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", secureScreenEnabled(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void setSecureScreen(PluginCall call) {
        final boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        getContext().getSharedPreferences(NATIVE_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SECURE_SCREEN, enabled).apply();
        getActivity().runOnUiThread(() -> {
            applySecureScreen(getActivity(), enabled);
            call.resolve();
        });
    }

    // ---------------------------------------------------------------- app lock (androidx.biometric — no Play Services)

    private static final int LOCK_AUTHENTICATORS = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    @PluginMethod
    public void getLockCapability(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok = BiometricManager.from(getContext()).canAuthenticate(LOCK_AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS;
        ret.put("available", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticate(final PluginCall call) {
        final String title = call.getString("title", "Unlock Staffsy");
        final String subtitle = call.getString("subtitle", "Confirm it's you");
        if (BiometricManager.from(getContext()).canAuthenticate(LOCK_AUTHENTICATORS) != BiometricManager.BIOMETRIC_SUCCESS) {
            // No secure lock screen enrolled: degrade gracefully (the UI explains the lock can't be enforced).
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("unavailable", true);
            call.resolve(ret);
            return;
        }
        final FragmentActivity activity = getActivity();
        activity.runOnUiThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(activity);
            BiometricPrompt prompt = new BiometricPrompt(activity, executor, new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    JSObject ret = new JSObject();
                    ret.put("success", true);
                    call.resolve(ret);
                }

                @Override
                public void onAuthenticationError(int errorCode, CharSequence errString) {
                    JSObject ret = new JSObject();
                    ret.put("success", false);
                    ret.put("message", errString == null ? "Authentication cancelled" : errString.toString());
                    call.resolve(ret);
                }
            });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setAllowedAuthenticators(LOCK_AUTHENTICATORS)
                .build();
            prompt.authenticate(info);
        });
    }

    // ---------------------------------------------------------------- device + Wi-Fi context

    @PluginMethod
    public void getDeviceInfo(PluginCall call) {
        JSObject ret = new JSObject();
        String model = (Build.MANUFACTURER == null ? "" : Build.MANUFACTURER + " ") + (Build.MODEL == null ? "" : Build.MODEL);
        ret.put("deviceModel", model.trim());
        ret.put("osVersion", "Android " + Build.VERSION.RELEASE);
        call.resolve(ret);
    }

    /** Current Wi-Fi SSID/BSSID, only when location permission is already held (Android gates Wi-Fi identity behind it). */
    @PluginMethod
    public void getWifiInfo(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            if (hasFineLocation()) {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                @SuppressWarnings("deprecation")
                WifiInfo info = wm == null ? null : wm.getConnectionInfo();
                if (info != null) {
                    String bssid = info.getBSSID();
                    String ssid = info.getSSID();
                    if (ssid != null && ssid.startsWith("\"") && ssid.endsWith("\"") && ssid.length() >= 2) ssid = ssid.substring(1, ssid.length() - 1);
                    if (bssid != null && !"02:00:00:00:00:00".equals(bssid)) ret.put("bssid", bssid);
                    if (ssid != null && !"<unknown ssid>".equals(ssid)) ret.put("ssid", ssid);
                }
            }
        } catch (Exception ignored) {
            // Wi-Fi corroboration is optional
        }
        call.resolve(ret);
    }

    // ---------------------------------------------------------------- forgot-to-punch reminder

    /** Schedules (replacing any previous) a one-shot local reminder at {@code atEpochMs}; ReminderWorker re-checks punch state first. */
    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        Double at = call.getDouble("atEpochMs");
        if (at == null) {
            call.reject("atEpochMs is required");
            return;
        }
        long delay = Math.max(0L, at.longValue() - System.currentTimeMillis());
        Data data = new Data.Builder()
            .putString("title", call.getString("title", "Forgot to punch in?"))
            .putString("body", call.getString("body", "Your shift has started and there's no punch yet."))
            .build();
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(ReminderWorker.class).setInitialDelay(delay, TimeUnit.MILLISECONDS).setInputData(data).build();
        WorkManager.getInstance(getContext()).enqueueUniqueWork(ReminderWorker.WORK_NAME, androidx.work.ExistingWorkPolicy.REPLACE, req);
        call.resolve();
    }

    @PluginMethod
    public void cancelReminder(PluginCall call) {
        WorkManager.getInstance(getContext()).cancelUniqueWork(ReminderWorker.WORK_NAME);
        call.resolve();
    }
}
