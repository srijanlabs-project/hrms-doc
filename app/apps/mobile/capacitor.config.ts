import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.staffsy.hrms",
  appName: "Staffsy",
  webDir: "dist",
  android: {
    // No analytics/crash-reporting SDKs and no Google Play Services dependency anywhere in this app.
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
    // HTTPS only. Debug builds still reach a plain-http LAN/emulator server through the debug-only
    // network_security_config override in android/app/src/debug/res/xml (never packaged in release).
    cleartext: false,
  },
  plugins: {
    // Route fetch/XHR through the native HTTP stack: no CORS preflights and no mixed-content blocking.
    CapacitorHttp: { enabled: true },
    SplashScreen: { launchAutoHide: false, backgroundColor: "#FFF9EF", showSpinner: false },
    Keyboard: { resize: "body", resizeOnFullScreen: true },
  },
};

export default config;
