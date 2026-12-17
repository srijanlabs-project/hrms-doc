import { assertOtpPolicy } from "../../platform/config/production-config";
import {
  buildSignInEmail,
  createOtpProvider,
  generateOtpCode,
  type HttpsPost,
  type MailTransport,
  Msg91OtpProvider,
  normalizeMobileNumber,
  OtpDeliveryError,
  RoutingOtpProvider,
  SmtpOtpProvider,
  StaticDevOtpProvider,
} from "./otp-provider";
import { parseStaticTenants, readMsg91Config, readSmtpConfig, resolveOtpMode, usesStaticCodeFor } from "./otp-config";

const SMTP_ENV = { SMTP_HOST: "smtp.example.com", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASS: "p", SMTP_FROM: "Staffsy <no-reply@example.com>" };
const MSG91_ENV = { MSG91_AUTH_KEY: "key-123", MSG91_TEMPLATE_ID: "tpl-1" };

describe("provider selection matrix", () => {
  it("defaults to static with nothing configured", () => {
    expect(resolveOtpMode({})).toBe("static");
  });
  it("prefers smtp, then msg91, when configured", () => {
    expect(resolveOtpMode({ ...SMTP_ENV })).toBe("smtp");
    expect(resolveOtpMode({ ...MSG91_ENV })).toBe("msg91");
    expect(resolveOtpMode({ ...SMTP_ENV, ...MSG91_ENV })).toBe("smtp");
  });
  it("honours an explicit OTP_PROVIDER", () => {
    expect(resolveOtpMode({ ...SMTP_ENV, ...MSG91_ENV, OTP_PROVIDER: "msg91" })).toBe("msg91");
    expect(resolveOtpMode({ ...SMTP_ENV, OTP_PROVIDER: "static" })).toBe("static");
  });
  it("rejects an explicit provider that is not configured, or unknown", () => {
    expect(() => resolveOtpMode({ OTP_PROVIDER: "smtp" })).toThrow(/SMTP/);
    expect(() => resolveOtpMode({ OTP_PROVIDER: "msg91" })).toThrow(/MSG91/);
    expect(() => resolveOtpMode({ OTP_PROVIDER: "carrier-pigeon" })).toThrow(/OTP_PROVIDER/);
  });
  it("accepts SMTP_URL and derives the sender from SMTP_USER when it is an address", () => {
    expect(readSmtpConfig({ SMTP_URL: "smtps://u:p@h:465", SMTP_FROM: "a@b.co" })?.url).toBeDefined();
    expect(readSmtpConfig({ SMTP_HOST: "h", SMTP_USER: "me@b.co" })?.from).toBe("me@b.co");
    expect(readSmtpConfig({ SMTP_HOST: "h" })).toBeNull();
    expect(readSmtpConfig({ SMTP_HOST: "h", SMTP_PORT: "465", SMTP_FROM: "a@b.co" })?.secure).toBe(true);
  });
  it("reads msg91 settings", () => {
    expect(readMsg91Config({ ...MSG91_ENV, MSG91_SENDER: "STAFFS" })).toMatchObject({ sender: "STAFFS", defaultCountryCode: "91" });
    expect(readMsg91Config({ MSG91_AUTH_KEY: "k" })).toBeNull();
  });
});

describe("static allow-list", () => {
  const env = { ...SMTP_ENV, STATIC_OTP_TENANTS: " Globex , demo " };
  it("parses codes case-insensitively", () => {
    expect(parseStaticTenants(" Globex , demo ,,")).toEqual(["globex", "demo"]);
  });
  it("keeps the static code for listed tenants only", () => {
    expect(usesStaticCodeFor(env, "GLOBEX")).toBe(true);
    expect(usesStaticCodeFor(env, "acme")).toBe(false);
    expect(usesStaticCodeFor({}, "acme")).toBe(true);
  });
  it("routes listed tenants to the static provider and others to the real channel", async () => {
    const sendMail = jest.fn().mockResolvedValue(undefined);
    const provider = createOtpProvider(env, { transport: { sendMail } });
    expect(provider.isStaticFor?.("globex")).toBe(true);
    expect(provider.isStaticFor?.("acme")).toBe(false);
    expect(await provider.send("a@b.co", { tenantCode: "globex" })).toBe("123456");
    expect(sendMail).not.toHaveBeenCalled();
    const code = await provider.send("a@b.co", { tenantCode: "acme" });
    expect(code).toMatch(/^\d{6}$/);
    await new Promise((r) => setImmediate(r));
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].text).toContain(code);
  });
  it("is static for everyone when no real provider exists", () => {
    const provider = createOtpProvider({});
    expect(provider).toBeInstanceOf(RoutingOtpProvider);
    expect(provider.isStaticFor?.("anything")).toBe(true);
  });
});

describe("generateOtpCode", () => {
  it("returns zero-padded 6-digit strings", () => {
    for (let i = 0; i < 200; i++) expect(generateOtpCode()).toMatch(/^\d{6}$/);
  });
});

describe("SmtpOtpProvider", () => {
  const config = readSmtpConfig(SMTP_ENV)!;
  it("sends a branded plain-text email with code, expiry and the ignore line", async () => {
    const sendMail = jest.fn().mockResolvedValue(undefined);
    const provider = new SmtpOtpProvider(config, { sendMail } as MailTransport);
    const code = await provider.send("alex@globex.example");
    await provider.whenIdle();
    const message = sendMail.mock.calls[0][0];
    expect(message.to).toBe("alex@globex.example");
    expect(message.from).toBe(config.from);
    expect(message.subject).toMatch(/Staffsy/);
    expect(message.text).toContain(code);
    expect(message.text).toMatch(/expires in 5 minutes/);
    expect(message.text).toMatch(/did not request/);
  });
  it("never throws or logs the code/address when delivery fails", async () => {
    const provider = new SmtpOtpProvider(config, { sendMail: jest.fn().mockRejectedValue(new Error("550 alex@globex.example rejected")) });
    const logged: string[] = [];
    (provider as unknown as { logger: { error: (m: string) => void } }).logger = { error: (m) => logged.push(m) };
    const code = await provider.send("alex@globex.example");
    await provider.whenIdle();
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain("a***@g***.example");
    expect(logged[0]).not.toContain("alex");
    expect(logged[0]).not.toContain(code);
    expect(logged[0]).not.toContain("550");
  });
  it("builds the email body", () => {
    expect(buildSignInEmail("042042").text).toContain("042042");
  });
});

describe("Msg91OtpProvider", () => {
  const config = readMsg91Config({ ...MSG91_ENV, MSG91_SENDER: "STAFFS" })!;
  it("normalises numbers", () => {
    expect(normalizeMobileNumber("98765 43210")).toBe("919876543210");
    expect(normalizeMobileNumber("+91-98765-43210")).toBe("919876543210");
    expect(normalizeMobileNumber("12345")).toBeNull();
    expect(normalizeMobileNumber(null)).toBeNull();
  });
  it("posts the code to MSG91 with the number from the employee record", async () => {
    const post = jest.fn<ReturnType<HttpsPost>, Parameters<HttpsPost>>().mockResolvedValue({ statusCode: 200, body: '{"type":"success"}' });
    const provider = new Msg91OtpProvider(config, undefined, post);
    const code = await provider.send("a@b.co", { lookupMobileNumber: async () => "9876543210" });
    await provider.whenIdle();
    const [url, headers, , timeout] = post.mock.calls[0]!;
    expect(url.hostname).toBe("control.msg91.com");
    expect(url.searchParams.get("mobile")).toBe("919876543210");
    expect(url.searchParams.get("otp")).toBe(code);
    expect(url.searchParams.get("template_id")).toBe("tpl-1");
    expect(url.searchParams.get("sender")).toBe("STAFFS");
    expect(headers.authkey).toBe("key-123");
    expect(timeout).toBe(5000);
  });
  it("falls back to email without a mobile number, else fails generically", async () => {
    const fallback = { send: jest.fn().mockResolvedValue("654321") };
    const withFallback = new Msg91OtpProvider(config, fallback);
    expect(await withFallback.send("a@b.co", { lookupMobileNumber: async () => null })).toBe("654321");
    const without = new Msg91OtpProvider(config);
    await expect(without.send("a@b.co", { lookupMobileNumber: async () => undefined })).rejects.toBeInstanceOf(OtpDeliveryError);
  });
  it("logs failures with the number masked", async () => {
    const post = jest.fn().mockRejectedValue(new Error("boom 919876543210"));
    const provider = new Msg91OtpProvider(config, undefined, post);
    const logged: string[] = [];
    (provider as unknown as { logger: { error: (m: string) => void } }).logger = { error: (m) => logged.push(m) };
    const code = await provider.send("a@b.co", { lookupMobileNumber: async () => "9876543210" });
    await provider.whenIdle();
    expect(logged[0]).toContain("***10");
    expect(logged[0]).not.toContain("9876543210");
    expect(logged[0]).not.toContain(code);
  });
  it("logs a rejected response", async () => {
    const post = jest.fn().mockResolvedValue({ statusCode: 200, body: '{"type":"error","message":"bad template"}' });
    const provider = new Msg91OtpProvider(config, undefined, post);
    const logged: string[] = [];
    (provider as unknown as { logger: { error: (m: string) => void } }).logger = { error: (m) => logged.push(m) };
    await provider.send("a@b.co", { lookupMobileNumber: async () => "9876543210" });
    await provider.whenIdle();
    expect(logged[0]).toMatch(/rejected/);
  });
  it("createOtpProvider wires msg91 with the email fallback", async () => {
    const sendMail = jest.fn().mockResolvedValue(undefined);
    const provider = createOtpProvider({ ...MSG91_ENV, ...SMTP_ENV, OTP_PROVIDER: "msg91" }, { transport: { sendMail } });
    await provider.send("a@b.co", { tenantCode: "acme", lookupMobileNumber: async () => null });
    await new Promise((r) => setImmediate(r));
    expect(sendMail).toHaveBeenCalled();
  });
});

describe("StaticDevOtpProvider", () => {
  it("returns the fixed code", async () => {
    expect(await new StaticDevOtpProvider().send("x@y.z")).toBe("123456");
  });
});

describe("production boot policy", () => {
  const logger = () => ({ warn: jest.fn(), error: jest.fn() });
  it("refuses to boot on the static code without ALLOW_STATIC_OTP", () => {
    expect(() => assertOtpPolicy({}, logger())).toThrow(/SMTP_\*\/MSG91_\* or ALLOW_STATIC_OTP=true/);
    expect(() => assertOtpPolicy({ STATIC_OTP_TENANTS: "demo" }, logger())).toThrow();
  });
  it("boots loudly with ALLOW_STATIC_OTP=true", () => {
    const l = logger();
    expect(() => assertOtpPolicy({ ALLOW_STATIC_OTP: "true" }, l)).not.toThrow();
    expect(l.error).toHaveBeenCalled();
  });
  it("boots quietly with a real provider, warning about allow-listed tenants", () => {
    const l = logger();
    expect(() => assertOtpPolicy({ ...SMTP_ENV, STATIC_OTP_TENANTS: "demo" }, l)).not.toThrow();
    expect(l.warn).toHaveBeenCalledWith(expect.stringContaining("demo"));
    expect(l.error).not.toHaveBeenCalled();
  });
  it("accepts msg91 alone", () => {
    expect(() => assertOtpPolicy({ ...MSG91_ENV }, logger())).not.toThrow();
  });
});
