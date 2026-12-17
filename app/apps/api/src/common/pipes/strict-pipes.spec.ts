import { StrictStringPipe, StrictUuidPipe } from "./strict-pipes";

const UUID = "bfcfbf4f-42c7-4f24-a592-b169dbf6564d";

describe("StrictUuidPipe", () => {
  it("accepts a UUID string", () => {
    expect(new StrictUuidPipe().transform(UUID)).toBe(UUID);
  });
  it("rejects objects, arrays and malformed strings", () => {
    const pipe = new StrictUuidPipe();
    expect(() => pipe.transform({ not: "x" })).toThrow();
    expect(() => pipe.transform([UUID])).toThrow();
    expect(() => pipe.transform("abc")).toThrow();
    expect(() => pipe.transform(undefined)).toThrow();
  });
  it("allows undefined when optional but still rejects bad values", () => {
    const pipe = new StrictUuidPipe({ optional: true });
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(() => pipe.transform({ not: "x" })).toThrow();
  });
});

describe("StrictStringPipe", () => {
  it("rejects non-strings and enforces allowed values / length", () => {
    expect(() => new StrictStringPipe().transform({ a: 1 })).toThrow();
    expect(() => new StrictStringPipe({ allowed: ["a"] }).transform("b")).toThrow();
    expect(() => new StrictStringPipe({ maxLength: 2 }).transform("abc")).toThrow();
    expect(new StrictStringPipe({ allowed: ["a"] }).transform("a")).toBe("a");
  });
});

describe("StrictIsoDatePipe", () => {
  const { StrictIsoDatePipe } = jest.requireActual("./strict-pipes");
  it("accepts YYYY-MM-DD only", () => {
    const pipe = new StrictIsoDatePipe();
    expect(pipe.transform("2026-12-16")).toBe("2026-12-16");
    expect(() => pipe.transform("2026-13-45")).toThrow();
    expect(() => pipe.transform({ gt: "2020-01-01" })).toThrow();
    expect(() => pipe.transform(["2026-12-16"])).toThrow();
  });
});
