import { assertSafeWebhookUrl, checkWebhookUrlSyntax, isBlockedAddress } from "./outbound-url-guard";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1", "127.1.2.3", "0.0.0.0", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "100.64.0.1", "100.127.255.254", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1",
    "::ffff:7f00:1", "::ffff:a9fe:a9fe", "64:ff9b::a00:1", "not-an-ip",
  ])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "172.15.255.255", "100.63.0.1", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "allows %s",
    (ip) => expect(isBlockedAddress(ip)).toBe(false),
  );
});

describe("checkWebhookUrlSyntax", () => {
  it("requires https in production", () => {
    expect(checkWebhookUrlSyntax("http://example.com/h", { production: true })).toEqual({ ok: false, code: "https-required" });
    expect(checkWebhookUrlSyntax("https://example.com/h", { production: true })).toEqual({ ok: true });
  });
  it("allows http outside production", () => {
    expect(checkWebhookUrlSyntax("http://example.com/h", { production: false })).toEqual({ ok: true });
  });
  it("rejects bad protocols, credentials and garbage", () => {
    expect(checkWebhookUrlSyntax("ftp://example.com").ok).toBe(false);
    expect(checkWebhookUrlSyntax("file:///etc/passwd").ok).toBe(false);
    expect(checkWebhookUrlSyntax("https://user:pw@example.com").ok).toBe(false);
    expect(checkWebhookUrlSyntax("nonsense").ok).toBe(false);
  });
  it.each([
    "https://localhost/x", "https://foo.localhost/x", "https://127.0.0.1/x", "https://[::1]/x",
    "https://169.254.169.254/latest/meta-data", "https://metadata.google.internal/x", "https://api.railway.internal/x",
    "https://printer.local/x", "https://10.1.2.3/x", "https://2130706433/x", "https://0x7f.1/x", "https://[::ffff:127.0.0.1]/x",
  ])("blocks %s", (u) => expect(checkWebhookUrlSyntax(u, { production: true })).toMatchObject({ ok: false, code: "blocked-address" }));
});

describe("assertSafeWebhookUrl", () => {
  it("blocks when any resolved address is private", async () => {
    const resolver = async () => [{ address: "8.8.8.8" }, { address: "10.0.0.1" }];
    expect(await assertSafeWebhookUrl("https://evil.example/x", { production: true, resolver })).toEqual({ ok: false, code: "blocked-address" });
  });
  it("allows when all resolved addresses are public", async () => {
    const resolver = async () => [{ address: "93.184.216.34" }];
    expect(await assertSafeWebhookUrl("https://ok.example/x", { production: true, resolver })).toEqual({ ok: true });
  });
  it("fails closed on resolution errors", async () => {
    const resolver = async () => { throw new Error("ENOTFOUND"); };
    expect(await assertSafeWebhookUrl("https://nx.example/x", { production: true, resolver })).toEqual({ ok: false, code: "unresolvable" });
  });
});
