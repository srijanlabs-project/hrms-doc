import { csvEscape } from "./csv-escape";

describe("csvEscape", () => {
  it("renders null/undefined as empty", () => {
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(undefined)).toBe("");
  });
  it("passes plain values through", () => {
    expect(csvEscape("hello")).toBe("hello");
    expect(csvEscape(42)).toBe("42");
    expect(csvEscape(true)).toBe("true");
  });
  it("does not prefix real negative numbers", () => {
    expect(csvEscape(-5.5)).toBe("-5.5");
  });
  it.each(["=1+1", "+1", "-1+2", "@SUM(A1)", "\tcmd", "\rcmd"])("neutralises string %j", (v) => {
    expect(csvEscape(v).replace(/^"|"$/g, "").startsWith("'")).toBe(true);
  });
  it("quotes commas, quotes, LF and CR", () => {
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape("a\nb")).toBe('"a\nb"');
    expect(csvEscape("a\rb")).toBe('"a\rb"');
  });
  it("combines prefix and quoting", () => {
    expect(csvEscape('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
  });
});
