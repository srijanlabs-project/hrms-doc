import { AppError } from "../errors/app-error";

/** Per-user upload rate: at most this many files per window (enforced via attempt-limiter, skipped when limiting is off). */
export const UPLOADS_PER_USER_LIMIT = 30;
export const UPLOADS_PER_USER_WINDOW_MS = 10 * 60 * 1000;

export const DEFAULT_TENANT_FILE_QUOTA_MB = 2048;

/** Per-tenant stored-bytes ceiling from `TENANT_FILE_QUOTA_MB` (default 2048 MB); unset, non-numeric or <= 0 falls back to the default. */
export function tenantQuotaBytes(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.TENANT_FILE_QUOTA_MB);
  const mb = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TENANT_FILE_QUOTA_MB;
  return Math.floor(mb * 1024 * 1024);
}

/** True when storing `incomingBytes` more on top of `usedBytes` would pass `quotaBytes`. */
export function wouldExceedQuota(usedBytes: number, incomingBytes: number, quotaBytes: number): boolean {
  return usedBytes + incomingBytes > quotaBytes;
}

export function uploadRateLimitKey(tenantId: string, userId: string): string {
  return `file-upload:${tenantId}:${userId}`;
}

/** 429: too many uploads by one user in the window. */
export class UploadRateLimitedError extends AppError {
  constructor() {
    super({
      errorRef: "ERR-RATE-002",
      code: "RATE-002",
      category: "rate-limit",
      severity: "medium",
      httpStatus: 429,
      message: `You have uploaded too many files. At most ${UPLOADS_PER_USER_LIMIT} uploads are allowed every ${UPLOADS_PER_USER_WINDOW_MS / 60000} minutes.`,
      userAction: "Wait a few minutes and try again.",
      retryable: true,
      tenantSafe: true,
      details: { retryAfterSeconds: UPLOADS_PER_USER_WINDOW_MS / 1000 },
    });
  }
}

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return String(mb >= 10 ? Math.round(mb) : Number(mb.toFixed(2)));
}

/** 413: the organisation's file storage allowance is used up. */
export class TenantFileQuotaExceededError extends AppError {
  constructor(quotaBytes: number) {
    super({
      errorRef: "ERR-QUOTA-001",
      code: "QUOTA-001",
      category: "business-rule",
      severity: "medium",
      httpStatus: 413,
      message: `Your organisation's file storage limit of ${formatMb(quotaBytes)} MB has been reached. Delete unused files or ask your administrator to raise the limit.`,
      userAction: "Free up storage or contact your administrator.",
      retryable: false,
      tenantSafe: true,
    });
  }
}
