import { assertFileUploadedByCaller, isFileOwnershipExempt } from "./file-ownership";

function fakePrisma(file: { uploadedByUserId: string | null } | null, roles: string[]) {
  const tx = {
    storedFile: { findFirst: jest.fn().mockResolvedValue(file) },
    user: { findFirst: jest.fn().mockResolvedValue({ roles }) },
  };
  return { withTenant: (_t: string, fn: (t: typeof tx) => unknown) => fn(tx) } as never;
}
const base = { tenantId: "t", userId: "u1", fileId: "f1" };

describe("assertFileUploadedByCaller", () => {
  it("passes for the uploader", async () => {
    await expect(assertFileUploadedByCaller(fakePrisma({ uploadedByUserId: "u1" }, ["employee"]), base)).resolves.toBeUndefined();
  });
  it("rejects another user's file and missing files", async () => {
    await expect(assertFileUploadedByCaller(fakePrisma({ uploadedByUserId: "u2" }, ["employee"]), base)).rejects.toThrow();
    await expect(assertFileUploadedByCaller(fakePrisma(null, ["employee"]), base)).rejects.toThrow();
  });
  it("exempts HR roles and ignores empty ids", async () => {
    await expect(assertFileUploadedByCaller(fakePrisma({ uploadedByUserId: "u2" }, ["hr_ops"]), base)).resolves.toBeUndefined();
    await expect(assertFileUploadedByCaller(fakePrisma(null, []), { ...base, fileId: undefined })).resolves.toBeUndefined();
    expect(isFileOwnershipExempt(["employee"])).toBe(false);
  });
});
