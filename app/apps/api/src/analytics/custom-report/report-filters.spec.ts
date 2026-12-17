import { parseFiltersParam, validateFilterValues } from "./report-filters";

describe("report filters", () => {
  it("accepts primitives and undefined", () => {
    expect(validateFilterValues(undefined)).toEqual({ ok: true, filters: undefined });
    expect(validateFilterValues({ a: "x", b: 1, c: true, d: null })).toMatchObject({ ok: true });
  });
  it("rejects nested objects, arrays and non-objects", () => {
    expect(validateFilterValues({ status: { not: "Active" } }).ok).toBe(false);
    expect(validateFilterValues({ status: ["a"] }).ok).toBe(false);
    expect(validateFilterValues([1]).ok).toBe(false);
    expect(validateFilterValues("str").ok).toBe(false);
    expect(validateFilterValues({ n: Infinity }).ok).toBe(false);
  });
  it("parses JSON safely", () => {
    expect(parseFiltersParam(undefined)).toEqual({ ok: true, filters: undefined });
    expect(parseFiltersParam("{bad").ok).toBe(false);
    expect(parseFiltersParam('{"status":"Active"}')).toEqual({ ok: true, filters: { status: "Active" } });
    expect(parseFiltersParam('{"status":{"contains":"A"}}').ok).toBe(false);
    expect(parseFiltersParam("null").ok).toBe(false);
  });
});
