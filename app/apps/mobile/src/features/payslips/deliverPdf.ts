import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const PREFIX = "payslip-";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read the downloaded file."));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Hands a downloaded PDF to the user.
 * - Android app: writes to the app cache (private to the app) and opens the system share sheet so it can be opened/saved/sent.
 * - Browser: opens an object URL in a new tab, falling back to a plain download if the popup is blocked.
 * Returns false when the user dismissed the share sheet (not an error).
 */
export async function deliverPdf(blob: Blob, fileName: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const { uri } = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
    try {
      await Share.share({ title: fileName, url: uri, dialogTitle: "Open or save payslip" });
      return true;
    } catch (e) {
      if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false;
      throw e;
    }
  }
  const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

/** Payslips are sensitive: remove any copies left in the app cache by earlier downloads. Best effort. */
export async function purgeCachedPayslips(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { files } = await Filesystem.readdir({ path: "", directory: Directory.Cache });
    await Promise.all(files.filter((f) => f.name.startsWith(PREFIX)).map((f) => Filesystem.deleteFile({ path: f.name, directory: Directory.Cache }).catch(() => undefined)));
  } catch {
    /* nothing to clean */
  }
}
