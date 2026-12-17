import { assertWithinLimit, clearAllLimits, consume, RateLimitedError, refund, reset, tryConsume } from "./attempt-limiter";

describe("attempt-limiter", () => {
  beforeEach(() => clearAllLimits());

  it("allows up to max hits in the window then blocks", () => {
    for (let i = 0; i < 3; i++) expect(consume("k", 3, 1000)).toBe(true);
    expect(consume("k", 3, 1000)).toBe(false);
  });

  it("keeps keys independent", () => {
    for (let i = 0; i < 3; i++) consume("a", 3, 1000);
    expect(consume("b", 3, 1000)).toBe(true);
  });

  it("throws a 429 error from assertWithinLimit", () => {
    assertWithinLimit("x", 1, 1000);
    expect(() => assertWithinLimit("x", 1, 1000)).toThrow(RateLimitedError);
  });

  it("forgets hits after reset", () => {
    assertWithinLimit("y", 1, 1000);
    reset("y");
    expect(() => assertWithinLimit("y", 1, 1000)).not.toThrow();
  });

  it("slides: old hits expire", async () => {
    consume("z", 1, 30);
    await new Promise((r) => setTimeout(r, 50));
    expect(consume("z", 1, 30)).toBe(true);
  });
});

describe("tryConsume / refund", () => {
  beforeEach(() => clearAllLimits());

  it("refuses at the cap without recording the blocked call", () => {
    for (let i = 0; i < 2; i++) expect(tryConsume("t", 2, 1000)).toBe(true);
    for (let i = 0; i < 5; i++) expect(tryConsume("t", 2, 1000)).toBe(false);
    refund("t");
    expect(tryConsume("t", 2, 1000)).toBe(true);
    expect(tryConsume("t", 2, 1000)).toBe(false);
  });

  it("refund uncounts a successful attempt", () => {
    expect(tryConsume("r", 1, 1000)).toBe(true);
    refund("r");
    expect(tryConsume("r", 1, 1000)).toBe(true);
  });

  it("refund on an unknown key is a no-op", () => {
    expect(() => refund("nope")).not.toThrow();
  });
});
