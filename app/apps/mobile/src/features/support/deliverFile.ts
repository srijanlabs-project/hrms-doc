import { sweepSharedFiles, writeAndShare } from "@/lib/shareFile";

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

/**
 * Hands a downloaded file to the user (share sheet on Android, new tab in a browser). The cached copy is deleted
 * right after the share sheet returns. Returns false when the user dismissed the sheet (not an error).
 */
export const deliverFile = (blob: Blob, fileName: string, mime?: string): Promise<boolean> => writeAndShare(blob, fileName, "Open or save document", mime);

/** Personal documents are sensitive: remove copies left in the app cache. Best effort. */
export const purgeCachedDocs = sweepSharedFiles;
