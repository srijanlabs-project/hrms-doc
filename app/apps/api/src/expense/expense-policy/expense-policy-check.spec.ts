import { checkCategoryCap } from "./expense-policy-check";

const basePolicy = {
  id: "p1",
  tenantId: "t1",
  scope: "Grade",
  scopeId: "g1",
  maxTravelClass: null,
  maxHotelStarRating: null,
  status: "Active",
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
} as const;

describe("checkCategoryCap", () => {
  it("returns undefined when no policy is configured", () => {
    expect(checkCategoryCap({ category: "Meals", amount: 1500 }, null)).toBeUndefined();
  });

  it("warns when a claim exceeds its category's cap", () => {
    const policy = { ...basePolicy, categoryCaps: [{ category: "Meals", maxAmount: 1000 }] };
    const warning = checkCategoryCap({ category: "Meals", amount: 1500 }, policy);
    expect(warning).toContain("₹1,500 exceeds the ₹1,000 cap for Meals claims");
  });

  it("does not warn when a claim is within its category's cap", () => {
    const policy = { ...basePolicy, categoryCaps: [{ category: "Meals", maxAmount: 1000 }] };
    expect(checkCategoryCap({ category: "Meals", amount: 500 }, policy)).toBeUndefined();
  });

  it("does not warn when no cap exists for the claim's category", () => {
    const policy = { ...basePolicy, categoryCaps: [{ category: "Meals", maxAmount: 1000 }] };
    expect(checkCategoryCap({ category: "Travel", amount: 999999 }, policy)).toBeUndefined();
  });
});
