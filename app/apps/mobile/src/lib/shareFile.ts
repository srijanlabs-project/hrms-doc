import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

/** The ONLY cache sub-folder exposed to other apps (android/app/src/main/res/xml/file_paths.xml). */
export const SHARED_DIR = "shared";
/** Grace period so the receiving app can finish reading the file after the share sheet returns. */
const DELETE_AFTER_MS = 20_000;

export function blobToBase64(blob: Blob): Promise<string> {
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

/** Deletes every file in the shared folder plus legacy top-level payslip/doc copies. Best effort. */
export async function sweepSharedFiles(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { files } = await Filesystem.readdir({ path: SHARED_DIR, directory: Directory.Cache });
    await Promise.all(files.map((f) => Filesystem.deleteFile({ path: `${SHARED_DIR}/${f.name}`, directory: Directory.Cache }).catch(() => undefined)));
  } catch {
    /* folder doesn't exist yet */
  }
  try {
    const { files } = await Filesystem.readdir({ path: "", directory: Directory.Cache });
    await Promise.all(
      files
        .filter((f) => f.name.startsWith("payslip-") || f.name.startsWith("staffsy-doc-"))
        .map((f) => Filesystem.deleteFile({ path: f.name, directory: Directory.Cache }).catch(() => undefined)),
    );
  } catch {
    /* nothing to clean */
  }
}

/**
 * Native: writes the file into the app's private cache `shared/` folder, opens the system share sheet, then removes
 * the file once the sheet has returned. Returns false when the user dismissed the sheet (not an error).
 * Browser: opens an object URL in a new tab (download fallback).
 */
export async function writeAndShare(blob: Blob, fileName: string, dialogTitle: string, mime?: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const path = `${SHARED_DIR}/${fileName}`;
    const { uri } = await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
    try {
      await Share.share({ title: fileName, url: uri, dialogTitle });
      return true;
    } catch (e) {
      if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false;
      throw e;
    } finally {
      setTimeout(() => void Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined), DELETE_AFTER_MS);
    }
  }
  const url = URL.createObjectURL(new Blob([blob], { type: mime || blob.type || "application/octet-stream" }));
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
