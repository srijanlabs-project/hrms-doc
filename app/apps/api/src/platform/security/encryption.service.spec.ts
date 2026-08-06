import { EncryptionService } from "./encryption.service";

describe("EncryptionService", () => {
  it("round-trips a plaintext value", () => {
    const service = new EncryptionService();
    const ciphertext = service.encrypt("1234567890");
    expect(ciphertext).not.toContain("1234567890");
    expect(service.decrypt(ciphertext)).toBe("1234567890");
  });

  it("produces a different ciphertext each time (random IV)", () => {
    const service = new EncryptionService();
    expect(service.encrypt("same-value")).not.toBe(service.encrypt("same-value"));
  });

  it("returns legacy plaintext as-is instead of throwing (bolted onto an already-live column)", () => {
    const service = new EncryptionService();
    expect(service.decrypt("1234567890123")).toBe("1234567890123");
    expect(service.decrypt("plain-account-number")).toBe("plain-account-number");
  });
});
