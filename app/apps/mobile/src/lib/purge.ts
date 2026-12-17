import { Preferences } from "@capacitor/preferences";
import { cancelReminder, secureRemovePrefix } from "@/lib/native";
import { sweepSharedFiles } from "@/lib/shareFile";

/** Device-level settings that are not personal data and survive sign-out. */
const KEEP_PREFIXES = ["staffsy.pref.", "staffsy.apiBase"];

/**
 * Sign-out purge: everything personal that was stored on the device is removed — remembered login, per-employee
 * bookkeeping (support.*, engage.*, usePersisted keys), sync cursor, pending offline punches, cached payslip/document
 * files. (The TanStack Query cache is cleared by the AuthProvider on the session change.)
 */
export async function purgeLocalData(): Promise<void> {
  try {
    const { keys } = await Preferences.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("staffsy.") && !KEEP_PREFIXES.some((p) => k.startsWith(p)))
        .map((k) => Preferences.remove({ key: k }).catch(() => undefined)),
    );
  } catch {
    /* nothing stored */
  }
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith("staffsy.") && !KEEP_PREFIXES.some((p) => k.startsWith(p))) localStorage.removeItem(k);
    }
  } catch {
    /* storage unavailable */
  }
  await Promise.all([sweepSharedFiles(), secureRemovePrefix("pending."), secureRemovePrefix("reminder."), cancelReminder()]);
}
