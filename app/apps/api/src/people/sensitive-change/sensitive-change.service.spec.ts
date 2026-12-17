import { differsFromCurrent, pickAllowedFields } from "./sensitive-change.service";

describe("sensitive change helpers", () => {
  it("keeps only whitelisted fields per target", () => {
    expect(pickAllowedFields("TaxProfile", { panNumber: "ABCDE1234F", taxResidencyCountry: "IN", taxRegime: "Old", id: "x" })).toEqual({
      panNumber: "ABCDE1234F",
      taxResidencyCountry: "IN",
    });
    expect(pickAllowedFields("PersonalDetail", { currentState: "Karnataka", currentCity: "Bengaluru" })).toEqual({ currentState: "Karnataka" });
  });

  it("ignores non-string values in stored JSON", () => {
    expect(pickAllowedFields("PersonalDetail", { currentState: { $set: "x" } })).toEqual({});
  });

  it("treats case/whitespace-only edits and unset fields as no change", () => {
    expect(differsFromCurrent(undefined, "Karnataka")).toBe(false);
    expect(differsFromCurrent(" karnataka ", "Karnataka")).toBe(false);
    expect(differsFromCurrent("Kerala", "Karnataka")).toBe(true);
    expect(differsFromCurrent("Kerala", null)).toBe(true);
    expect(differsFromCurrent("", null)).toBe(false);
  });
});
