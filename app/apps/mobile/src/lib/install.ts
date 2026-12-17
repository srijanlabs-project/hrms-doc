import { secureGet, secureSet } from "@/lib/native";

const KEY = "installId";
let cached: string | null = null;

/** Stable random id for this app install (not a hardware id — nothing about the phone is fingerprinted). Kept in the secure store. */
export async function getInstallId(): Promise<string> {
  if (cached) return cached;
  const existing = await secureGet(KEY).catch(() => null);
  cached = existing ?? `inst-${crypto.randomUUID()}`;
  if (!existing) await secureSet(KEY, cached).catch(() => undefined);
  return cached;
}
