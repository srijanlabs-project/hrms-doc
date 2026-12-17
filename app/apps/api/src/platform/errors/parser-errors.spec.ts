import { bodyParserErrorStatus } from "./parser-errors";

describe("bodyParserErrorStatus", () => {
  it("passes through body-parser client errors", () => {
    expect(bodyParserErrorStatus(Object.assign(new Error("too large"), { status: 413, type: "entity.too.large" }))).toBe(413);
    expect(bodyParserErrorStatus(Object.assign(new Error("charset"), { statusCode: 415, type: "charset.unsupported" }))).toBe(415);
    expect(bodyParserErrorStatus(Object.assign(new SyntaxError("json"), { status: 400, type: "entity.parse.failed" }))).toBe(400);
  });
  it("maps corrupt gzip bodies to 400", () => {
    expect(bodyParserErrorStatus(Object.assign(new Error("incorrect header check"), { code: "Z_DATA_ERROR", errno: -3 }))).toBe(400);
    expect(bodyParserErrorStatus(Object.assign(new Error("unexpected end of file"), { code: "Z_BUF_ERROR" }))).toBe(400);
  });
  it("ignores everything else", () => {
    expect(bodyParserErrorStatus(new Error("boom"))).toBeNull();
    expect(bodyParserErrorStatus(Object.assign(new Error("x"), { status: 404 }))).toBeNull();
    expect(bodyParserErrorStatus(Object.assign(new Error("x"), { status: 500, type: "x" }))).toBeNull();
    expect(bodyParserErrorStatus(null)).toBeNull();
    expect(bodyParserErrorStatus("str")).toBeNull();
  });
});
