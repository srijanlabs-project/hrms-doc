import { violatesSegregationOfDuties } from "./segregation-of-duties";

describe("violatesSegregationOfDuties", () => {
  it("flags when the acting employee is the requester", () => {
    expect(violatesSegregationOfDuties("emp-1", "emp-1")).toBe(true);
  });

  it("does not flag a different acting employee", () => {
    expect(violatesSegregationOfDuties("emp-1", "emp-2")).toBe(false);
  });

  it("does not flag when the acting employee is unresolved", () => {
    expect(violatesSegregationOfDuties("emp-1", null)).toBe(false);
    expect(violatesSegregationOfDuties("emp-1", undefined)).toBe(false);
  });
});
