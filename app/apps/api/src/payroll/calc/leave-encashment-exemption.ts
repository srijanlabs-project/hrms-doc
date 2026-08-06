import { round2 } from "./payroll-calculator";

/** Section 10(10AA) — non-government employee leave-encashment exemption on payout, lowest of: amount received, the statutory lifetime ceiling, and 10 months' average salary. Real average-salary uses the last 10 months' basic+DA; DA isn't modeled here, so monthlyBasic stands in for it. */
const SECTION_10_10AA_CEILING = 2_500_000;
const AVERAGE_SALARY_MONTHS = 10;

export function computeLeaveEncashmentExemption(
  leaveEncashment: number,
  monthlyBasic: number,
): { exempt: number; taxable: number } {
  const exempt = round2(Math.min(leaveEncashment, SECTION_10_10AA_CEILING, monthlyBasic * AVERAGE_SALARY_MONTHS));
  return { exempt, taxable: round2(Math.max(0, leaveEncashment - exempt)) };
}
