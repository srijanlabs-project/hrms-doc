import { hashDeviceSecret } from "./biometric-device.service";
import { unauthorizedDevice, verifyDeviceSecret } from "./biometric-ingest.service";

describe("verifyDeviceSecret", () => {
  const hash = hashDeviceSecret("s3cret");
  it("accepts the right secret for an existing device", () => {
    expect(verifyDeviceSecret("s3cret", hash)).toBe(true);
  });
  it("rejects a wrong secret", () => {
    expect(verifyDeviceSecret("other", hash)).toBe(false);
  });
  it("rejects when the device does not exist, even for the decoy's own secret", () => {
    expect(verifyDeviceSecret("anything", undefined)).toBe(false);
    expect(verifyDeviceSecret("decoy-device-secret-never-issued", undefined)).toBe(false);
  });
  it("uses one uniform 401", () => {
    const e = unauthorizedDevice();
    expect(e.httpStatus).toBe(401);
    expect(e.code).toBe("DEVICE-001");
  });
});
