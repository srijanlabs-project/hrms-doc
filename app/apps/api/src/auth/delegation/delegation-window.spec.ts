import { validateDelegationWindow } from "./delegation-window";

const now = new Date("2026-12-16T10:00:00Z");
const codes = (e: { code: string }[]) => e.map((x) => x.code);

describe("validateDelegationWindow", () => {
  it("accepts a short future window and exactly 90 days", () => {
    expect(validateDelegationWindow(new Date("2026-12-16"), new Date("2026-12-20"), now)).toEqual([]);
    expect(validateDelegationWindow(new Date("2026-12-16"), new Date("2027-03-15"), now)).toEqual([]);
  });
  it("rejects more than 90 days, inverted and past windows", () => {
    expect(codes(validateDelegationWindow(new Date("2026-12-16"), new Date("2027-03-16"), now))).toEqual(["TOO_LONG"]);
    expect(codes(validateDelegationWindow(new Date("2026-12-20"), new Date("2026-12-16"), now))).toEqual(["BEFORE_START"]);
    expect(codes(validateDelegationWindow(new Date("2026-01-01"), new Date("2026-01-05"), now))).toEqual(["IN_PAST"]);
    expect(codes(validateDelegationWindow(new Date("nope"), new Date("2026-01-05"), now))).toEqual(["INVALID_DATE"]);
  });
});
