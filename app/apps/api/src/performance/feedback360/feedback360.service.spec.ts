import { MIN_RATERS_FOR_SUMMARY, summarize } from "./feedback360.service";

function campaign(completedRatings: number[]) {
  return {
    id: "c1",
    cycleYear: 2026,
    closedAt: new Date(),
    raters: [
      ...completedRatings.map((rating, i) => ({ status: "Completed", rating, strengths: `s${completedRatings.length - i}`, developmentAreas: `d${i}` })),
      { status: "Invited", rating: null, strengths: "secret", developmentAreas: null },
    ],
  } as never;
}

describe("feedback360 summarize k-anonymity", () => {
  it("suppresses everything below the floor", () => {
    const r = summarize(campaign([5, 4]));
    expect(r.suppressed).toBe(true);
    expect(r.averageRating).toBeNull();
    expect(r.strengths).toEqual([]);
    expect(r.responseCount).toBe(2);
  });
  it("releases aggregate at the floor, ignores uncompleted raters, sorts text", () => {
    const r = summarize(campaign([5, 4, 3]));
    expect(MIN_RATERS_FOR_SUMMARY).toBe(3);
    expect(r.suppressed).toBe(false);
    expect(r.averageRating).toBe(4);
    expect(r.strengths).toEqual(["s1", "s2", "s3"]);
  });
});
