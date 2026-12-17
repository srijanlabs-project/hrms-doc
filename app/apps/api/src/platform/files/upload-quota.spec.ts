import { DEFAULT_TENANT_FILE_QUOTA_MB, tenantQuotaBytes, TenantFileQuotaExceededError, UploadRateLimitedError, uploadRateLimitKey, wouldExceedQuota } from "./upload-quota";

describe("upload quota", () => {
  it("defaults to 2048 MB and honours TENANT_FILE_QUOTA_MB", () => {
    expect(tenantQuotaBytes({})).toBe(DEFAULT_TENANT_FILE_QUOTA_MB * 1024 * 1024);
    expect(tenantQuotaBytes({ TENANT_FILE_QUOTA_MB: "100" })).toBe(100 * 1024 * 1024);
    expect(tenantQuotaBytes({ TENANT_FILE_QUOTA_MB: "0.5" })).toBe(512 * 1024);
  });
  it("ignores unusable values", () => {
    for (const bad of ["abc", "-5", "0", "", "NaN", "Infinity"]) {
      expect(tenantQuotaBytes({ TENANT_FILE_QUOTA_MB: bad })).toBe(DEFAULT_TENANT_FILE_QUOTA_MB * 1024 * 1024);
    }
  });
  it("detects when an upload would pass the ceiling (boundary inclusive)", () => {
    expect(wouldExceedQuota(90, 10, 100)).toBe(false);
    expect(wouldExceedQuota(90, 11, 100)).toBe(true);
    expect(wouldExceedQuota(0, 0, 0)).toBe(false);
  });
  it("keys the rate limiter per tenant and user", () => {
    expect(uploadRateLimitKey("t1", "u1")).not.toBe(uploadRateLimitKey("t1", "u2"));
    expect(uploadRateLimitKey("t1", "u1")).not.toBe(uploadRateLimitKey("t2", "u1"));
  });
  it("renders 429 and 413 with clear messages", () => {
    const rl = new UploadRateLimitedError();
    expect(rl.httpStatus).toBe(429);
    expect(rl.message).toMatch(/30 uploads/);
    const q = new TenantFileQuotaExceededError(2048 * 1024 * 1024);
    expect(q.httpStatus).toBe(413);
    expect(q.message).toMatch(/2048 MB/);
  });
});
