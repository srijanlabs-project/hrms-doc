import { numberToIndianWords } from "./number-to-words";

describe("numberToIndianWords", () => {
  it("returns ZERO ONLY for 0", () => {
    expect(numberToIndianWords(0)).toBe("ZERO ONLY");
  });

  it("spells a plain hundreds value", () => {
    expect(numberToIndianWords(905)).toBe("NINE HUNDRED FIVE ONLY");
  });

  it("spells a value with thousands, lakhs, and hundreds — matching the real reference document's example", () => {
    // Rs. 1,378,905 -> "THIRTEEN LAKHS SEVENTY EIGHT THOUSAND NINE HUNDRED FIVE ONLY"
    expect(numberToIndianWords(1_378_905)).toBe("THIRTEEN LAKHS SEVENTY EIGHT THOUSAND NINE HUNDRED FIVE ONLY");
  });

  it("spells a crore-scale value", () => {
    expect(numberToIndianWords(2_00_00_000)).toBe("TWO CRORES ONLY");
  });

  it("rounds paise away to the nearest rupee", () => {
    expect(numberToIndianWords(905.6)).toBe(numberToIndianWords(906));
  });
});
