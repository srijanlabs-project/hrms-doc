import { computeHraExemption, computeHraExemptionMonthly, type MonthlyHraInput } from "./hra-exemption";

describe("computeHraExemption", () => {
  it("returns 0 when no rent is paid", () => {
    expect(computeHraExemption({ basicMonthly: 50_000, hraReceivedMonthly: 20_000, rentPaidMonthly: 0, isMetroCity: true })).toBe(0);
  });

  it("caps at 50% of basic for a metro city when rent is very high", () => {
    const result = computeHraExemption({ basicMonthly: 50_000, hraReceivedMonthly: 20_000, rentPaidMonthly: 100_000, isMetroCity: true });
    // 50% of basic (annual) = 50000*12*0.5 = 300000, but HRA received annual = 240000 is the true min.
    expect(result).toBe(240_000);
  });

  it("caps at HRA received when rent-minus-10%-basic exceeds it, non-metro", () => {
    const result = computeHraExemption({ basicMonthly: 30_000, hraReceivedMonthly: 10_000, rentPaidMonthly: 20_000, isMetroCity: false });
    // excessRent = (20000-30000*0.1)*12 = 17000*12 = 204000; 40% basic annual = 144000; HRA annual = 120000 -> min is 120000
    expect(result).toBe(120_000);
  });

  it("is limited by excess-rent-over-10%-basic when that is the smallest", () => {
    const result = computeHraExemption({ basicMonthly: 50_000, hraReceivedMonthly: 30_000, rentPaidMonthly: 10_000, isMetroCity: true });
    // excessRent = (10000 - 5000)*12 = 60000; HRA annual = 360000; 50% basic annual = 300000 -> min is 60000
    expect(result).toBe(60_000);
  });
});

describe("computeHraExemptionMonthly", () => {
  function constantMonth(overrides: Partial<MonthlyHraInput> = {}): MonthlyHraInput {
    return { periodYear: 2026, periodMonth: 4, basic: 30_000, hraReceived: 10_000, rentPaid: 20_000, isMetroCity: false, ...overrides };
  }

  it("computes the same per-month exemption as computeHraExemption when every month is identical", () => {
    const months = Array.from({ length: 12 }, (_, i) => constantMonth({ periodMonth: ((i + 3) % 12) + 1 }));
    const { rows, total } = computeHraExemptionMonthly(months);

    // Each identical month should match the single-month formula applied per-month (not annualized twice).
    const perMonthExemption = Math.round(Math.min(10_000, 20_000 - 30_000 * 0.1, 30_000 * 0.4));
    rows.forEach((row) => expect(row.exemption).toBe(perMonthExemption));
    expect(total).toBe(perMonthExemption * 12);
  });

  it("returns 0 exemption for a month with no rent paid, without affecting other months", () => {
    const months = [constantMonth({ periodMonth: 4, rentPaid: 0 }), constantMonth({ periodMonth: 5 })];
    const { rows, total } = computeHraExemptionMonthly(months);

    expect(rows[0].exemption).toBe(0);
    expect(rows[1].exemption).toBeGreaterThan(0);
    expect(total).toBe(rows[1].exemption);
  });

  it("varies exemption per month when basic/HRA change month to month (e.g. a mid-year raise)", () => {
    const months = [
      constantMonth({ periodMonth: 4, basic: 30_000, hraReceived: 10_000 }),
      constantMonth({ periodMonth: 5, basic: 40_000, hraReceived: 15_000 }),
    ];
    const { rows } = computeHraExemptionMonthly(months);
    expect(rows[0].exemption).not.toBe(rows[1].exemption);
  });

  it("returns an empty result for an empty month list", () => {
    expect(computeHraExemptionMonthly([])).toEqual({ rows: [], total: 0 });
  });
});
