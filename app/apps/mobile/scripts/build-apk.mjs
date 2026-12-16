// Builds the debug APK with Android Studio's bundled JDK 21 (the system JDK may be too new for AGP)
// and copies it to dist-apk/staffsy-debug.apk. Run via `npm run android:apk` (which syncs web assets first).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const androidDir = join(root, "android");
const isWin = process.platform === "win32";

const jbrCandidates = [
  process.env.STAFFSY_JAVA_HOME,
  "C:\\Program Files\\Android\\Android Studio\\jbr",
  "/Applications/Android Studio.app/Contents/jbr/Contents/Home",
  "/opt/android-studio/jbr",
].filter(Boolean);
const javaHome = jbrCandidates.find((p) => existsSync(p)) ?? process.env.JAVA_HOME;
if (!javaHome) {
  console.error("No JDK found. Install Android Studio (bundled JBR) or set STAFFSY_JAVA_HOME to a JDK 17/21.");
  process.exit(1);
}

const sdkDir =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  (isWin ? join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk") : join(process.env.HOME ?? "", "Android", "Sdk"));

const localProps = join(androidDir, "local.properties");
if (!existsSync(localProps)) {
  if (!existsSync(sdkDir)) {
    console.error(`Android SDK not found at ${sdkDir}. Set ANDROID_HOME.`);
    process.exit(1);
  }
  writeFileSync(localProps, `sdk.dir=${sdkDir.replace(/\\/g, "\\\\")}\n`);
}

const env = { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdkDir };
const gradlew = isWin ? ".\\gradlew.bat" : "./gradlew";
console.log(`JAVA_HOME=${javaHome}\n> ${gradlew} assembleDebug`);
const res = spawnSync(gradlew, ["assembleDebug"], { cwd: androidDir, env, stdio: "inherit", shell: isWin });
if (res.status !== 0) process.exit(res.status ?? 1);

const apk = join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
if (!existsSync(apk)) {
  console.error(`Build succeeded but APK not found at ${apk}`);
  process.exit(1);
}
const outDir = join(root, "dist-apk");
mkdirSync(outDir, { recursive: true });
const out = join(outDir, "staffsy-debug.apk");
copyFileSync(apk, out);
console.log(`\nAPK: ${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);
