import { checkOrigin, parseAllowedOrigins, type OriginCheckInput } from "./origin-check";

const base: OriginCheckInput = {
  method: "POST",
  hasSessionCookie: true,
  host: "hr.example.com",
  contentType: "application/json",
  allowedOrigins: [],
};

describe("checkOrigin", () => {
  it("allows same-origin cookie POST", () => {
    expect(checkOrigin({ ...base, origin: "https://hr.example.com", secFetchSite: "same-origin" })).toEqual({ ok: true });
  });
  it("allows same host with explicit port", () => {
    expect(checkOrigin({ ...base, host: "localhost:3211", origin: "http://localhost:3211" })).toEqual({ ok: true });
  });
  it("rejects a foreign Origin", () => {
    expect(checkOrigin({ ...base, origin: "https://evil.example" })).toEqual({ ok: false, reason: "cross-origin" });
  });
  it("rejects the opaque null Origin", () => {
    expect(checkOrigin({ ...base, origin: "null" })).toEqual({ ok: false, reason: "cross-origin" });
  });
  it("rejects a same-host origin on another port", () => {
    expect(checkOrigin({ ...base, host: "localhost:3211", origin: "http://localhost:9999" }).ok).toBe(false);
  });
  it("allows a foreign Origin that is on the allow-list", () => {
    expect(checkOrigin({ ...base, origin: "https://admin.example.com/", allowedOrigins: ["https://admin.example.com"] })).toEqual({ ok: true });
  });
  it("honours the forwarded host only when supplied by the caller", () => {
    expect(checkOrigin({ ...base, host: "internal:3000", forwardedHost: "hr.example.com", origin: "https://hr.example.com" })).toEqual({ ok: true });
    expect(checkOrigin({ ...base, host: "internal:3000", origin: "https://hr.example.com" }).ok).toBe(false);
  });
  it("rejects Sec-Fetch-Site cross-site without an Origin match", () => {
    expect(checkOrigin({ ...base, secFetchSite: "cross-site" })).toEqual({ ok: false, reason: "cross-site" });
  });
  it("allows same-site and none (browser-initiated) fetches without Origin", () => {
    expect(checkOrigin({ ...base, secFetchSite: "same-site" })).toEqual({ ok: true });
    expect(checkOrigin({ ...base, secFetchSite: "none" })).toEqual({ ok: true });
  });
  it("exempts requests without the session cookie", () => {
    expect(checkOrigin({ ...base, hasSessionCookie: false, origin: "https://evil.example" })).toEqual({ ok: true });
  });
  it("never blocks GET/HEAD/OPTIONS", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      expect(checkOrigin({ ...base, method, origin: "https://evil.example" })).toEqual({ ok: true });
    }
  });
  it("rejects form-style content types on cookie-authenticated mutations", () => {
    expect(checkOrigin({ ...base, contentType: "text/plain;charset=UTF-8" })).toEqual({ ok: false, reason: "form-content-type" });
    expect(checkOrigin({ ...base, contentType: "application/x-www-form-urlencoded" })).toEqual({ ok: false, reason: "form-content-type" });
  });
  it("allows multipart uploads and bodiless mutations", () => {
    expect(checkOrigin({ ...base, contentType: "multipart/form-data; boundary=x", origin: "https://hr.example.com" })).toEqual({ ok: true });
    expect(checkOrigin({ ...base, contentType: undefined })).toEqual({ ok: true });
  });
});

describe("parseAllowedOrigins", () => {
  it("normalises, trims and drops empties", () => {
    expect(parseAllowedOrigins(" HTTPS://A.example.com/ , ,https://b.example.com")).toEqual(["https://a.example.com", "https://b.example.com"]);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });
});
