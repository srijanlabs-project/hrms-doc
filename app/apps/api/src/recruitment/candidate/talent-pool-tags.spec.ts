import { buildTagCounts, candidateTagSet, matchesTag, normalizeTag } from "./talent-pool-tags";

const c = (tags: string[], pool: string[]) => ({ tags, poolTags: pool.map((tag) => ({ tag })) });

describe("talent pool tag helpers", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeTag("  Java ")).toBe("java");
  });

  it("merges intake tags and pool tags into one case-insensitive set", () => {
    expect([...candidateTagSet(c(["Java", " "], ["JAVA", "Senior"]))].sort()).toEqual(["java", "senior"]);
  });

  it("matches a filter against either tag source, ignoring case", () => {
    expect(matchesTag(c(["Java"], []), "java")).toBe(true);
    expect(matchesTag(c([], ["Java"]), "JAVA")).toBe(true);
    expect(matchesTag(c(["Go"], ["Rust"]), "java")).toBe(false);
    expect(matchesTag(c([], []), undefined)).toBe(true);
    expect(matchesTag(c([], []), "  ")).toBe(true);
  });

  it("counts each candidate once per tag, ordered by popularity then name", () => {
    const counts = buildTagCounts([c(["Java"], ["java", "Senior"]), c([], ["JAVA"]), c(["Go"], [])]);
    expect(counts).toEqual([
      { tag: "Java", count: 2 },
      { tag: "Go", count: 1 },
      { tag: "Senior", count: 1 },
    ]);
  });
});
