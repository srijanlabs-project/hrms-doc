import { parseApiResponse, safeFetch } from "./http";
import type { StoredFile } from "./types";

/**
 * File Storage engine client. Separate from apiRequest() in http.ts because
 * uploads are multipart (no JSON Content-Type, browser sets its own
 * boundary) and downloads are a plain authenticated link, not a JSON fetch.
 */
export async function uploadFile(file: File): Promise<StoredFile> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await safeFetch("/api/v1/files", {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  return parseApiResponse<StoredFile>(res, "/files");
}

/**
 * Same-origin link — the session cookie rides along automatically, no fetch() needed.
 * The server forces `Content-Disposition: attachment` for non-image files, so callers should render this
 * with `download` + `rel="noopener noreferrer"` (see FileLink) and must never inline it into the page as HTML.
 */
export function fileDownloadUrl(fileId: string): string {
  return `/api/v1/files/${fileId}`;
}

/** Starts a browser download for a same-origin GET URL without opening a blank tab or navigating the SPA. */
export function triggerDownload(url: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
