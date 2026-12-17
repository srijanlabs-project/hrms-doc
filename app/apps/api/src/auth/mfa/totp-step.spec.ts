import { authenticator } from "otplib";
import { matchTotpStep } from "./totp-step";

describe("matchTotpStep", () => {
  const secret = authenticator.generateSecret();

  it("returns the current step for a valid code", () => {
    const code = authenticator.generate(secret);
    expect(matchTotpStep(secret, code)).toBe(Math.floor(Date.now() / 30000));
  });
  it("returns null for wrong or malformed codes", () => {
    const code = authenticator.generate(secret);
    const wrong = code === "000000" ? "000001" : "000000";
    expect(matchTotpStep(secret, wrong)).toBeNull();
    expect(matchTotpStep(secret, "12345")).toBeNull();
    expect(matchTotpStep(secret, "abcdef")).toBeNull();
  });
});
