import { validateClaimBounds } from "./expense-claim-validation";

const now = new Date("2026-12-16T10:00:00Z");
const codes = (e: { code: string }[]) => e.map((x) => x.code);

describe("validateClaimBounds", () => {
  it("accepts today and a recent date", () => {
    expect(validateClaimBounds({ amount: 100, gstAmount: 18, expenseDate: new Date("2026-12-16") }, now)).toEqual([]);
    expect(validateClaimBounds({ amount: 100, expenseDate: new Date("2026-06-01") }, now)).toEqual([]);
  });
  it("rejects future and too-old dates", () => {
    expect(codes(validateClaimBounds({ amount: 1, expenseDate: new Date("2026-12-20") }, now))).toEqual(["FUTURE_DATE"]);
    expect(codes(validateClaimBounds({ amount: 1, expenseDate: new Date("2025-01-01") }, now))).toEqual(["TOO_OLD"]);
  });
  it("bounds gstAmount to 0..amount", () => {
    expect(codes(validateClaimBounds({ amount: 100, gstAmount: 101, expenseDate: now }, now))).toEqual(["OUT_OF_RANGE"]);
    expect(codes(validateClaimBounds({ amount: 100, gstAmount: -1, expenseDate: now }, now))).toEqual(["OUT_OF_RANGE"]);
    expect(validateClaimBounds({ amount: 100, gstAmount: 100, expenseDate: now }, now)).toEqual([]);
  });
});
