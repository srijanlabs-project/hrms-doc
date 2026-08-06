import { checkProbationEligibility } from "./probation-eligibility-check";

describe("checkProbationEligibility", () => {
  it("warns for Annual leave while on probation", () => {
    expect(checkProbationEligibility("Annual", true)).toBeDefined();
  });

  it("does not warn for Sick leave while on probation", () => {
    expect(checkProbationEligibility("Sick", true)).toBeUndefined();
  });

  it("does not warn for Annual leave once confirmed", () => {
    expect(checkProbationEligibility("Annual", false)).toBeUndefined();
  });
});
