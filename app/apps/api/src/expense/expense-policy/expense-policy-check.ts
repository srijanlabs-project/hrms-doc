import type { ExpensePolicy } from "@prisma/client";

/**
 * Foundation-style warn-only check — mirrors grade-band-check.ts and
 * travel/itinerary/travel-policy-check.ts's checkTravelPolicy exactly. Never
 * blocks: no live tenant has an ExpensePolicy configured today, so a hard
 * block would reject existing expense-claim behavior.
 */
export function checkCategoryCap(
  claim: { category: string; amount: number },
  policy: (ExpensePolicy & { categoryCaps: { category: string; maxAmount: number }[] }) | null,
): string | undefined {
  if (!policy) return undefined;
  const cap = policy.categoryCaps.find((c) => c.category === claim.category);
  if (!cap) return undefined;
  if (claim.amount > cap.maxAmount) {
    return `₹${claim.amount.toLocaleString("en-IN")} exceeds the ₹${cap.maxAmount.toLocaleString("en-IN")} cap for ${claim.category} claims.`;
  }
  return undefined;
}
