import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const PREFIX = "staffsy-doc-";

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "text/plain": "txt",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

/** A safe cache file name: letters/digits only, with the extension the file type implies (or the original's). */
export function safeFileName(title: string, mime: string, original?: string): string {
  const base = title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "document";
  const fromOriginal = original && /\.[A-Za-z0-9]{1,5}$/.test(original) ? original.slice(original.lastIndexOf(".") + 1).toLowerCase() : undefined;
  const ext = EXT[mime] ?? fromOriginal ?? "bin";
  return `${PREFIX}${base}.${ext}`;
}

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
 * Hands a downloaded file to the user.
 * - Android app: writes to the app's private cache and opens the system share sheet (open / save / send).
 * - Browser: opens an object URL in a new tab, falling back to a plain download if the popup is blocked.
 * Returns false when the user dismissed the share sheet (not an error).
 */
export async function deliverFile(blob: Blob, fileName: string, mime?: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const { uri } = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
    try {
      await Share.share({ title: fileName, url: uri, dialogTitle: "Open or save document" });
      return true;
    } catch (e) {
      if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false;
      throw e;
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

/** Personal documents are sensitive: remove copies left in the app cache by earlier opens. Best effort. */
export async function purgeCachedDocs(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { files } = await Filesystem.readdir({ path: "", directory: Directory.Cache });
    await Promise.all(files.filter((f) => f.name.startsWith(PREFIX)).map((f) => Filesystem.deleteFile({ path: f.name, directory: Directory.Cache }).catch(() => undefined)));
  } catch {
    /* nothing to clean */
  }
}
