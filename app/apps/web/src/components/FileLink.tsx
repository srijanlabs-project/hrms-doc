import type { ReactNode } from "react";
import { fileDownloadUrl } from "../lib/api/files";

/**
 * Link to a stored file (/api/v1/files/:id). The API forces `Content-Disposition: attachment` for
 * everything except raster images, so this is always a download — `download` is set explicitly so the
 * browser never navigates the SPA away (or renders an error JSON in place of the app) and `noopener
 * noreferrer` keeps the opened context isolated. Images (when the caller knows the MIME type) may open
 * in a new tab for viewing. File content is never inlined into the DOM as HTML.
 */
export function FileLink({
  fileId,
  mimeType,
  fileName,
  className,
  children,
}: {
  fileId: string;
  mimeType?: string;
  fileName?: string;
  className?: string;
  children: ReactNode;
}) {
  const isViewableImage = mimeType !== undefined && /^image\/(png|jpe?g|gif|webp)$/i.test(mimeType);
  return isViewableImage ? (
    <a href={fileDownloadUrl(fileId)} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <a href={fileDownloadUrl(fileId)} download={fileName ?? ""} rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
