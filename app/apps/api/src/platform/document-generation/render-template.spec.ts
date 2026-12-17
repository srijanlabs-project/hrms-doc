import { renderTemplate } from "./render-template";

describe("renderTemplate", () => {
  it("substitutes own fields", () => {
    expect(renderTemplate("Hi {{ name }}, {{name}}", { name: "Ada" })).toBe("Hi Ada, Ada");
  });
  it("leaves unknown placeholders untouched", () => {
    expect(renderTemplate("{{missing}}", {})).toBe("{{missing}}");
  });
  it("does not resolve prototype properties", () => {
    expect(renderTemplate("{{constructor}} {{__proto__}} {{toString}} {{hasOwnProperty}}", {})).toBe(
      "{{constructor}} {{__proto__}} {{toString}} {{hasOwnProperty}}",
    );
  });
});
