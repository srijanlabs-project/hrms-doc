import { sweepSharedFiles, writeAndShare } from "@/lib/shareFile";

/**
 * Hands a downloaded PDF to the user via the system share sheet (native) or a new tab (browser).
 * The cached copy lives only in the private `shared/` cache folder and is removed right after the sheet returns.
 * Returns false when the user dismissed the share sheet (not an error).
 */
export const deliverPdf = (blob: Blob, fileName: string): Promise<boolean> => writeAndShare(blob, fileName, "Open or save payslip", "application/pdf");

/** Payslips are sensitive: remove any copies left in the app cache. Best effort. */
export const purgeCachedPayslips = sweepSharedFiles;
