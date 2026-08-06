import type { ExpensePolicy } from "@prisma/client";

export type TravelPolicyWarning = string | undefined;

const TRAVEL_CLASS_RANK: Record<string, number> = { Economy: 0, PremiumEconomy: 1, Business: 2, First: 3 };

/**
 * Foundation-style warn-only check — mirrors grade-band-check.ts exactly.
 * Never blocks: no live tenant has an ExpensePolicy configured today, so a
 * hard block would reject existing itinerary-building behavior. `policy` is
 * whatever ExpensePolicyRepository.findEffective() resolved for the
 * traveling employee's grade/designation/department; null means no policy
 * is configured at any scope level, so nothing is checked.
 */
export function checkTravelPolicy(
  segment: { mode: string; travelClass?: string | null; hotelStarRating?: number | null },
  policy: (ExpensePolicy & { categoryCaps?: unknown }) | null,
): TravelPolicyWarning {
  if (!policy) return undefined;

  if (segment.travelClass && policy.maxTravelClass && (segment.mode === "Flight" || segment.mode === "Train")) {
    const segmentRank = TRAVEL_CLASS_RANK[segment.travelClass];
    const maxRank = TRAVEL_CLASS_RANK[policy.maxTravelClass];
    if (segmentRank != null && maxRank != null && segmentRank > maxRank) {
      return `${segment.travelClass} exceeds the allowed class (${policy.maxTravelClass}) for this employee's policy tier.`;
    }
  }

  if (segment.hotelStarRating != null && policy.maxHotelStarRating != null && segment.mode === "Hotel") {
    if (segment.hotelStarRating > policy.maxHotelStarRating) {
      return `${segment.hotelStarRating}-star exceeds the allowed hotel tier (${policy.maxHotelStarRating}-star) for this employee's policy tier.`;
    }
  }

  return undefined;
}
