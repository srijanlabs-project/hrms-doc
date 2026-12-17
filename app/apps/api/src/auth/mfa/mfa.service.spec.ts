import { authenticator } from "otplib";
import { MfaService } from "./mfa.service";

function makeService(overrides: Record<string, unknown> = {}) {
  const repo: any = {
    claimTotpStep: jest.fn().mockResolvedValue(true),
    findById: jest.fn(),
    revoke: jest.fn().mockResolvedValue({ id: "f1", status: "Revoked" }),
    ...overrides,
  };
  const ctx: any = { store: { tenantId: "t1", userId: "u1" }, correlationId: "c" };
  return { service: new MfaService(repo, ctx), repo };
}

describe("MfaService TOTP handling", () => {
  const secret = authenticator.generateSecret();

  it("verifyCode accepts a code once and refuses its replay", () => {
    const { service } = makeService();
    const code = authenticator.generate(secret);
    expect(service.verifyCode(secret, code)).toBe(true);
    expect(service.verifyCode(secret, code)).toBe(false);
  });

  it("verifyCode accepts encrypted secrets transparently", () => {
    const { service } = makeService();
    const encrypted = (service as any).encryption.encrypt(secret);
    expect(encrypted).toContain(".");
    expect(service.verifyCode(encrypted, authenticator.generate(secret))).toBe(true);
  });

  it("verifyFactorCode refuses a step already used", async () => {
    const { service, repo } = makeService();
    const step = Math.floor(Date.now() / 30000);
    const factor = { id: "f1", tenantId: "t1", secretBase32: secret, lastUsedTotpStep: step };
    expect(await service.verifyFactorCode(factor, authenticator.generate(secret))).toBe(false);
    expect(repo.claimTotpStep).not.toHaveBeenCalled();
  });

  it("verifyFactorCode claims the step and upgrades legacy plaintext secrets", async () => {
    const { service, repo } = makeService();
    const factor = { id: "f1", tenantId: "t1", secretBase32: secret, lastUsedTotpStep: null };
    expect(await service.verifyFactorCode(factor, authenticator.generate(secret))).toBe(true);
    const [, , , upgraded] = repo.claimTotpStep.mock.calls[0];
    expect(typeof upgraded).toBe("string");
    expect(upgraded).toContain(".");
  });

  it("revoke requires a valid code", async () => {
    const { service, repo } = makeService({
      findById: jest.fn().mockResolvedValue({ id: "f1", userId: "u1", tenantId: "t1", status: "Active", secretBase32: secret, lastUsedTotpStep: null }),
    });
    const code = authenticator.generate(secret);
    const wrong = code === "000000" ? "000001" : "000000";
    await expect(service.revoke("f1", wrong)).rejects.toMatchObject({ httpStatus: 409 });
    expect(repo.revoke).not.toHaveBeenCalled();
    await expect(service.revoke("f1", code)).resolves.toBeDefined();
    expect(repo.revoke).toHaveBeenCalledWith("t1", "f1");
  });

  it("revoke of someone else's factor is a not-found", async () => {
    const { service } = makeService({ findById: jest.fn().mockResolvedValue({ id: "f1", userId: "other", status: "Active" }) });
    await expect(service.revoke("f1", "123456")).rejects.toMatchObject({ httpStatus: 404 });
  });
});
