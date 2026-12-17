/**
 * Upload / download policy for the File Storage engine (pure, unit-tested).
 *
 * Uploads are restricted to an allow-list of document/image types, the type is verified
 * against the file's magic bytes where the format has one, and the *canonical* type —
 * never the client's claim — is what gets stored. Downloads only render inline for
 * formats that cannot run script in the app's origin (raster images and PDF); everything
 * else is forced to download.
 */

export const ALLOWED_UPLOAD_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
] as const;

export const INLINE_SAFE_MIME_TYPES: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
  "application/x-pdf": "application/pdf",
  "text/x-csv": "text/csv",
  "application/csv": "text/csv",
};

const OOXML = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
const OLE2 = new Set(["application/msword", "application/vnd.ms-excel"]);
const ALLOWED = new Set<string>(ALLOWED_UPLOAD_MIME_TYPES);

export function normalizeMimeType(raw: string | undefined | null): string {
  const base = (raw ?? "").split(";")[0].trim().toLowerCase();
  return ALIASES[base] ?? base;
}

/** Identifies formats that carry a reliable signature; returns undefined otherwise. */
export function sniffMimeType(buf: Buffer): string | undefined {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString("latin1"))) return "image/gif";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.length >= 12 && buf.subarray(4, 8).toString("latin1") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("latin1");
    if (["heic", "heix", "hevc", "hevx", "heim", "heis"].includes(brand)) return "image/heic";
    if (["mif1", "msf1", "heif"].includes(brand)) return "image/heif";
  }
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return "application/zip";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return "application/x-ole2";
  return undefined;
}

function looksLikeText(buf: Buffer): boolean {
  const head = buf.subarray(0, 8192);
  for (const b of head) if (b === 0) return false;
  return true;
}

export type UploadCheck = { ok: true; mimeType: string } | { ok: false; message: string };

/**
 * PDF names that run code or open files/URLs when the document is opened. Legitimate user uploads (scans, certificates,
 * letters) never need them. Matched case-sensitively (PDF names are case-sensitive) after `#xx` name-escapes are decoded,
 * so `/J#61vaScript` cannot hide one. `/JS` must end the name (followed by whitespace, `(`, `<`, `/`, `[`).
 * The app's own generated PDFs (payslips, letters, Form 16) are written by the server and never pass through uploads.
 */
const PDF_ACTIVE_CONTENT = /\/(?:JavaScript|Launch|EmbeddedFile|OpenAction)(?![A-Za-z0-9])|\/JS(?=[\s(<\/[])/;

/** True when the PDF bytes contain an active-content name (see PDF_ACTIVE_CONTENT). Pure. */
export function pdfHasActiveContent(buf: Buffer): boolean {
  const text = buf.toString("latin1");
  if (PDF_ACTIVE_CONTENT.test(text)) return true;
  if (!text.includes("#")) return false;
  return PDF_ACTIVE_CONTENT.test(text.replace(/#([0-9A-Fa-f]{2})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16))));
}

/**
 * Validates a client-supplied upload and returns the canonical MIME type to store.
 * A missing / application/octet-stream claim is accepted only when the bytes identify
 * an allowed image or PDF (some mobile pickers send no type).
 */
export function checkUpload(claimedType: string | undefined, buffer: Buffer): UploadCheck {
  const result = checkUploadType(claimedType, buffer);
  if (result.ok && result.mimeType === "application/pdf" && pdfHasActiveContent(buffer)) {
    return { ok: false, message: "This PDF contains scripts or embedded actions and cannot be uploaded. Re-save it as a plain PDF (for example by printing to PDF) and try again." };
  }
  return result;
}

function checkUploadType(claimedType: string | undefined, buffer: Buffer): UploadCheck {
  const claimed = normalizeMimeType(claimedType);
  const sniffed = sniffMimeType(buffer);

  if (buffer.length === 0) return { ok: false, message: "The file is empty." };

  if (claimed === "" || claimed === "application/octet-stream") {
    if (sniffed && ALLOWED.has(sniffed)) return { ok: true, mimeType: sniffed };
    return { ok: false, message: "This file type is not allowed." };
  }
  if (!ALLOWED.has(claimed)) return { ok: false, message: "This file type is not allowed." };

  if (INLINE_SAFE_MIME_TYPES.has(claimed) || claimed === "image/heic" || claimed === "image/heif") {
    if (sniffed !== claimed && !(claimed === "image/heic" && sniffed === "image/heif") && !(claimed === "image/heif" && sniffed === "image/heic")) {
      return { ok: false, message: "The file's contents do not match its declared type." };
    }
    return { ok: true, mimeType: sniffed ?? claimed };
  }
  if (OOXML.has(claimed)) {
    if (sniffed !== "application/zip") return { ok: false, message: "The file's contents do not match its declared type." };
    return { ok: true, mimeType: claimed };
  }
  if (OLE2.has(claimed)) {
    if (sniffed !== "application/x-ole2") return { ok: false, message: "The file's contents do not match its declared type." };
    return { ok: true, mimeType: claimed };
  }
  // text/plain, text/csv — no signature; require it to actually be text and not another known binary format.
  if (sniffed || !looksLikeText(buffer)) return { ok: false, message: "The file's contents do not match its declared type." };
  return { ok: true, mimeType: claimed };
}

/** What Content-Type to send for a stored file; anything not allow-listed is an opaque download. */
export function downloadContentType(storedMime: string): string {
  const m = normalizeMimeType(storedMime);
  return ALLOWED.has(m) ? m : "application/octet-stream";
}

export function isInlineSafe(storedMime: string): boolean {
  return INLINE_SAFE_MIME_TYPES.has(normalizeMimeType(storedMime));
}

/** Filesystem-safe file name: basename only, [A-Za-z0-9._-], bounded length, extension preserved. */
export function sanitizeStorageName(originalName: string, maxLength = 80): string {
  const base = (originalName ?? "").split(/[/\\]/).pop() ?? "";
  const cleaned = base.normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[.]+/, "").replace(/_+/g, "_");
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 ? cleaned.slice(dot, dot + 11) : "";
  const stem = (dot > 0 ? cleaned.slice(0, dot) : cleaned).slice(0, Math.max(1, maxLength - ext.length));
  return `${stem || "file"}${ext}`;
}

/** Content-Disposition value that cannot be broken out of by a hostile file name. */
export function contentDisposition(kind: "inline" | "attachment", originalName: string): string {
  const fallback = sanitizeStorageName(originalName, 100);
  const encoded = encodeURIComponent((originalName ?? "file").slice(0, 200)).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
