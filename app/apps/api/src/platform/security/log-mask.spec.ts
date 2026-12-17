import { Prisma } from "@prisma/client";
import { describeError, maskEmail, maskPhone, maskRecipient, redactSecrets, safeErrorStack, sanitizeForLog } from "./log-mask";

describe("log-mask", () => {
  it("masks emails", () => {
    expect(maskEmail("alex.carter@globex.example")).toBe("a***@g***.example");
    expect(maskEmail("a@d.com")).toBe("a***@d***.com");
    expect(maskEmail("nonsense")).toBe("***");
    expect(maskEmail(undefined)).toBe("***");
  });
  it("never leaks the local part or domain", () => {
    const masked = maskEmail("rahul.sharma@staffsy.in");
    expect(masked).not.toContain("rahul");
    expect(masked).not.toContain("staffsy");
  });
  it("masks phone numbers down to the last two digits", () => {
    expect(maskPhone("+91 98765 43210")).toBe("***10");
    expect(maskPhone("12")).toBe("***");
    expect(maskPhone(null)).toBe("***");
  });
  it("masks by recipient type", () => {
    expect(maskRecipient("a@b.co")).toBe("a***@b***.co");
    expect(maskRecipient("+919876543210")).toBe("***10");
  });
  it("describes errors without their message", () => {
    expect(describeError(Object.assign(new Error("secret value"), { code: "P2002" }))).toBe("Error (P2002)");
    expect(describeError(new TypeError("x"))).toBe("TypeError");
    expect(describeError("boom")).toBe("string");
  });
});

describe("sanitizeForLog", () => {
  it("strips CR/LF and control characters so a value cannot forge log lines", () => {
    const out = sanitizeForLog("hello\r\n[ERROR] forged\u001b[31m\u2028x\u0000");
    expect(out).not.toMatch(/[\r\n\u001b\u2028\u0000]/);
    expect(out).toContain("forged");
  });
  it("truncates and tolerates non-strings", () => {
    expect(sanitizeForLog("a".repeat(500), 10)).toBe("aaaaaaaaaa...");
    expect(sanitizeForLog(undefined)).toBe("");
    expect(sanitizeForLog(42)).toBe("42");
  });
  it("makes masked recipients single-line even for hostile addresses", () => {
    expect(maskEmail("x@y.com\r\nFAKE LOG LINE")).not.toMatch(/[\r\n]/);
  });
});

describe("redactSecrets / safeErrorStack", () => {
  it("redacts bearer tokens, JWTs and credential assignments", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk";
    const out = redactSecrets(`Authorization: Bearer abc.def-ghi token=${jwt} password: hunter2 cookie=staffsy_session=zzz`);
    expect(out).not.toContain("abc.def-ghi");
    expect(out).not.toContain("eyJhbGci");
    expect(out).not.toContain("hunter2");
    expect(out).not.toContain("zzz");
  });
  it("keeps frames but drops the message of Prisma errors (they embed request data)", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Invalid `prisma.user.create()` data: { email: 'victim@x.com', password: 'p4ss' }", {
      code: "P2002",
      clientVersion: "test",
    });
    const stack = safeErrorStack(err)!;
    expect(stack).not.toContain("victim@x.com");
    expect(stack).not.toContain("p4ss");
    expect(stack).toContain("P2002");
    expect(stack).toMatch(/\n\s+at /);
  });
  it("scrubs credentials and newlines in ordinary error messages", () => {
    const err = new Error("upstream said:\nAuthorization: Bearer secret.token.value");
    const stack = safeErrorStack(err)!;
    expect(stack).not.toContain("secret.token.value");
    expect(stack.split("\n")[0]).not.toMatch(/\r/);
    expect(stack.split("\n").filter((l) => !/^\s+at /.test(l))).toHaveLength(1);
  });
  it("returns undefined for non-errors", () => {
    expect(safeErrorStack("boom")).toBeUndefined();
  });
});
