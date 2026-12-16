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
    // Dev/UAT builds may point at a plain-http API (e.g. the emulator's host loopback). Production serves https.
    cleartext: true,
  },
  plugins: {
    // Route fetch/XHR through the native HTTP stack: no CORS preflights and no mixed-content blocking.
    CapacitorHttp: { enabled: true },
    SplashScreen: { launchAutoHide: false, backgroundColor: "#FFF9EF", showSpinner: false },
    Keyboard: { resize: "body", resizeOnFullScreen: true },
  },
};

export default config;
