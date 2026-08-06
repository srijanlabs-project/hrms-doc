import { checkTravelPolicy } from "./travel-policy-check";

const basePolicy = {
  id: "p1",
  tenantId: "t1",
  scope: "Grade",
  scopeId: "g1",
  status: "Active",
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
} as const;

describe("checkTravelPolicy", () => {
  it("returns undefined when no policy is configured", () => {
    expect(checkTravelPolicy({ mode: "Flight", travelClass: "Business" }, null)).toBeUndefined();
  });

  it("warns when a Flight segment exceeds the max travel class", () => {
    const policy = { ...basePolicy, maxTravelClass: "Economy", maxHotelStarRating: null };
    const warning = checkTravelPolicy({ mode: "Flight", travelClass: "Business" }, policy);
    expect(warning).toContain("Business exceeds the allowed class (Economy)");
  });

  it("does not warn when a Flight segment is within the max travel class", () => {
    const policy = { ...basePolicy, maxTravelClass: "Business", maxHotelStarRating: null };
    expect(checkTravelPolicy({ mode: "Flight", travelClass: "Economy" }, policy)).toBeUndefined();
  });

  it("does not check travelClass for non-Flight/Train modes", () => {
    const policy = { ...basePolicy, maxTravelClass: "Economy", maxHotelStarRating: null };
    expect(checkTravelPolicy({ mode: "Car", travelClass: "Business" }, policy)).toBeUndefined();
  });

  it("warns when a Hotel segment exceeds the max star rating", () => {
    const policy = { ...basePolicy, maxTravelClass: null, maxHotelStarRating: 3 };
    const warning = checkTravelPolicy({ mode: "Hotel", hotelStarRating: 5 }, policy);
    expect(warning).toContain("5-star exceeds the allowed hotel tier (3-star)");
  });

  it("does not warn when a Hotel segment is within the max star rating", () => {
    const policy = { ...basePolicy, maxTravelClass: null, maxHotelStarRating: 5 };
    expect(checkTravelPolicy({ mode: "Hotel", hotelStarRating: 3 }, policy)).toBeUndefined();
  });
});
