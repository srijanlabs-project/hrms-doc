import { MAX_INPUT_DEPTH, findInputViolation, findRequestViolation, hasUnsafeCharacters, inputSanitizerMiddleware } from "./input-sanitizer";

function nested(depth: number): unknown {
  let v: unknown = "leaf";
  for (let i = 0; i < depth; i++) v = { a: v };
  return v;
}

describe("hasUnsafeCharacters", () => {
  it("flags NUL and lone surrogates", () => {
    expect(hasUnsafeCharacters("a\u0000b")).toBe(true);
    expect(hasUnsafeCharacters("\ud800@x.com")).toBe(true);
    expect(hasUnsafeCharacters("x\udc00")).toBe(true);
    expect(hasUnsafeCharacters("\ud800")).toBe(true);
  });
  it("accepts ordinary text, emoji pairs and non-Latin scripts", () => {
    expect(hasUnsafeCharacters("")).toBe(false);
    expect(hasUnsafeCharacters("alex.carter@globex.example")).toBe(false);
    expect(hasUnsafeCharacters("नमस्ते 😀 ok\n\t")).toBe(false);
  });
});

describe("findInputViolation", () => {
  it("passes clean nested input", () => {
    expect(findInputViolation({ a: ["x", { b: 1, c: null, d: true }], e: "ok" })).toBeNull();
    expect(findInputViolation(undefined)).toBeNull();
    expect(findInputViolation(null)).toBeNull();
    expect(findInputViolation(42)).toBeNull();
  });
  it("reports the path of a NUL byte in arrays and objects", () => {
    expect(findInputViolation({ items: [{ name: "ok" }, { name: "bad\u0000" }] })).toMatchObject({
      path: "body.items[1].name",
      code: "INVALID_CHARACTER",
    });
  });
  it("flags a lone surrogate in a key", () => {
    expect(findInputViolation({ "k\ud800": 1 })).toMatchObject({ code: "INVALID_CHARACTER" });
  });
  it("rejects prototype-probing keys, including the one JSON.parse creates", () => {
    expect(findInputViolation(JSON.parse('{"__proto__":{"x":1}}'))).toMatchObject({ code: "FORBIDDEN_KEY" });
    expect(findInputViolation({ a: { constructor: { x: 1 } } })).toMatchObject({ code: "FORBIDDEN_KEY", path: "body.a.constructor" });
    expect(findInputViolation({ prototype: 1 })).toMatchObject({ code: "FORBIDDEN_KEY" });
  });
  it("allows nesting up to the limit and rejects beyond it", () => {
    expect(findInputViolation(nested(MAX_INPUT_DEPTH))).toBeNull();
    expect(findInputViolation(nested(MAX_INPUT_DEPTH + 1))).toMatchObject({ code: "TOO_DEEP" });
  });
  it("does not recurse unboundedly on very deep input", () => {
    expect(findInputViolation(nested(5000))).toMatchObject({ code: "TOO_DEEP" });
  });
  it("walks deep arrays too", () => {
    let v: unknown = "x";
    for (let i = 0; i < MAX_INPUT_DEPTH + 2; i++) v = [v];
    expect(findInputViolation(v)).toMatchObject({ code: "TOO_DEEP" });
  });
});

describe("findRequestViolation / middleware", () => {
  it("checks body, query and params", () => {
    expect(findRequestViolation({ body: {}, query: { a: "b" }, params: { id: "x" } } as never)).toBeNull();
    expect(findRequestViolation({ body: {}, query: { a: "b\u0000" }, params: {} } as never)).toMatchObject({ path: "query.a" });
    expect(findRequestViolation({ body: {}, query: {}, params: { id: "\ud800" } } as never)).toMatchObject({ path: "params.id" });
  });

  function run(req: Record<string, unknown>) {
    const res = {
      headers: {} as Record<string, string>,
      statusCode: 0,
      payload: undefined as unknown,
      setHeader(k: string, v: string) {
        this.headers[k] = v;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(p: unknown) {
        this.payload = p;
      },
    };
    const next = jest.fn();
    inputSanitizerMiddleware()({ header: () => undefined, ...req } as never, res as never, next);
    return { res, next };
  }

  it("calls next for clean requests", () => {
    const { next, res } = run({ body: { email: "a@b.co" }, query: {}, params: {} });
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(0);
  });

  it("answers 422 with the canonical envelope for hostile input", () => {
    const { next, res } = run({ body: { email: "\ud800@x.com" }, query: {}, params: {} });
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(422);
    expect(res.payload).toMatchObject({ error: { code: "VALIDATION-001", httpStatus: 422, fieldErrors: [{ field: "body.email" }] } });
    expect(res.headers["X-Correlation-Id"]).toBeTruthy();
  });
});
