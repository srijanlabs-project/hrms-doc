import { Preferences } from "@capacitor/preferences";

const KEY = "staffsy.installId";
let cached: string | null = null;

/** Stable random id for this app install (not a hardware id — nothing about the phone is fingerprinted). */
export async function getInstallId(): Promise<string> {
  if (cached) return cached;
  const { value } = await Preferences.get({ key: KEY });
  cached = value ?? `inst-${crypto.randomUUID()}`;
  if (!value) await Preferences.set({ key: KEY, value: cached });
  return cached;
}
