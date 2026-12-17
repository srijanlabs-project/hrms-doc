import { toPublicStatus } from "./public-status";

describe("toPublicStatus", () => {
  it("collapses internal stages", () => {
    expect(toPublicStatus("Applied")).toBe("Applied");
    for (const s of ["Screening", "Interview", "Offer", "Whatever"]) expect(toPublicStatus(s)).toBe("In Review");
    for (const s of ["Hired", "Rejected"]) expect(toPublicStatus(s)).toBe("Decision Made");
  });
});
