import { parse, validate, buildSchema } from "graphql";
import { depthLimitRule } from "./depth-limit";
import { httpStatusFromGraphQLErrors } from "./http-status.plugin";
import { clampPage, complexityLimitRule } from "./query-limits";

const schema = buildSchema(`
  type Employee { id: ID name: String boss: Employee }
  type Query { employees(limit: Int): [Employee!]! }
`);

const check = (query: string, rules = [complexityLimitRule({ maxFieldsPerSelection: 20, maxTotalFields: 100, maxAliases: 20 })]) =>
  validate(schema, parse(query), rules).map((e) => e.message);

describe("complexityLimitRule", () => {
  it("accepts a normal query", () => {
    expect(check("{ employees { id name boss { id } } }")).toEqual([]);
  });
  it("rejects alias amplification", () => {
    const aliases = Array.from({ length: 25 }, (_, i) => `a${i}: employees { id }`).join(" ");
    expect(check(`{ ${aliases} }`)[0]).toMatch(/too many/i);
  });
  it("rejects too many fields in one selection, including via fragments", () => {
    const fields = Array.from({ length: 30 }, (_, i) => `n${i}: name`).join(" ");
    expect(check(`query { employees { ...F } } fragment F on Employee { ${fields} }`)[0]).toMatch(/too many/i);
  });
  it("rejects when the total field count exceeds the cap", () => {
    const rule = complexityLimitRule({ maxFieldsPerSelection: 20, maxTotalFields: 10 });
    expect(check("{ employees { id name boss { id name boss { id name boss { id name } } } } }", [rule])[0]).toMatch(/too many fields/i);
  });
  it("does not count introspection fields", () => {
    expect(check("{ __schema { types { name } } employees { id } }")).toEqual([]);
  });
});

describe("depthLimitRule", () => {
  it("counts inline fragments as depth", () => {
    const q = "{ employees { ... on Employee { ... on Employee { ... on Employee { id } } } } }";
    expect(validate(schema, parse(q), [depthLimitRule(3)]).length).toBe(1);
    expect(validate(schema, parse("{ employees { boss { id } } }"), [depthLimitRule(3)])).toEqual([]);
  });
});

describe("clampPage", () => {
  it("applies defaults and clamps", () => {
    expect(clampPage()).toEqual({ limit: 50, offset: 0 });
    expect(clampPage(1000, -5)).toEqual({ limit: 200, offset: 0 });
    expect(clampPage(0, 10)).toEqual({ limit: 1, offset: 10 });
    expect(clampPage(10.9, 2.2)).toEqual({ limit: 10, offset: 2 });
  });
});

describe("httpStatusFromGraphQLErrors", () => {
  it("maps authentication errors to 401", () => {
    expect(httpStatusFromGraphQLErrors([{ extensions: { code: "AUTH-001", httpStatus: 401 } }])).toBe(401);
    expect(httpStatusFromGraphQLErrors([{ extensions: { code: "X" } }])).toBeUndefined();
    expect(httpStatusFromGraphQLErrors(undefined)).toBeUndefined();
  });
});
