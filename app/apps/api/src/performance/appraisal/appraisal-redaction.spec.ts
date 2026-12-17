import { redactForSubject } from "./appraisal-redaction";

const base = { id: "a", managerRating: 2, managerComments: "weak", calibratedRating: 2, managerSubmittedAt: new Date() };

describe("redactForSubject", () => {
  it("hides manager data before Finalized", () => {
    for (const status of ["Draft", "SelfSubmitted", "ManagerReviewed"]) {
      const r = redactForSubject({ ...base, status });
      expect(r.managerRating).toBeNull();
      expect(r.managerComments).toBeNull();
      expect(r.calibratedRating).toBeNull();
    }
  });
  it("shows everything once Finalized", () => {
    expect(redactForSubject({ ...base, status: "Finalized" }).managerRating).toBe(2);
  });
});
