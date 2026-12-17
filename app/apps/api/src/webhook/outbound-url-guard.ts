import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * SSRF guard for outbound webhook URLs. Pure address/hostname classification
 * (unit-tested) plus a thin DNS-resolving wrapper. Run at subscription time AND
 * again at send time (DNS can change between the two).
 */

export type UrlCheckResult = { ok: true } | { ok: false; code: string };

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "instance-data.ec2.internal",
]);
const BLOCKED_SUFFIXES = [".internal", ".local", ".localhost", ".localdomain", ".lan", ".home.arpa"];

function parseIPv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.some((n) => Number.isNaN(n) || n > 255) ? null : nums;
}

function isBlockedIPv4(ip: string): boolean {
  const p = parseIPv4(ip);
  if (!p) return true; // unparseable → treat as unsafe
  const [a, b, c] = p;
  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF protocol / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast, reserved, broadcast
  return false;
}

/** Expands an IPv6 literal to 8 16-bit groups, or null if malformed. Handles an embedded IPv4 tail. */
function expandIPv6(ip: string): number[] | null {
  let addr = ip.split("%")[0].toLowerCase();
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const q = parseIPv4(v4[1]);
    if (!q) return null;
    addr = addr.slice(0, -v4[1].length) + ((q[0] << 8) | q[1]).toString(16) + ":" + ((q[2] << 8) | q[3]).toString(16);
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...(halves.length === 2 ? Array(missing).fill("0") : []), ...tail];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

function isBlockedIPv6(ip: string): boolean {
  const g = expandIPv6(ip);
  if (!g) return true;
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  // IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d), NAT64 (64:ff9b::/96): check embedded v4.
  const embedded = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) return isBlockedIPv4(embedded);
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isBlockedIPv4(embedded);
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  return false;
}

/** True when the literal IP (v4 or v6) must never be contacted. */
export function isBlockedAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isBlockedIPv4(ip);
  if (family === 6) return isBlockedIPv6(ip);
  return true;
}

/** Syntactic check of the URL itself (no DNS). */
export function checkWebhookUrlSyntax(raw: string, opts: { production?: boolean } = {}): UrlCheckResult {
  const production = opts.production ?? process.env.NODE_ENV === "production";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, code: "invalid-url" };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !production)) {
    return { ok: false, code: production ? "https-required" : "invalid-protocol" };
  }
  if (url.username || url.password) return { ok: false, code: "credentials-not-allowed" };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return { ok: false, code: "invalid-url" };
  if (isIP(host)) return isBlockedAddress(host) ? { ok: false, code: "blocked-address" } : { ok: true };
  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, code: "blocked-address" };
  }
  return { ok: true };
}

export type Resolver = (hostname: string) => Promise<{ address: string }[]>;

const defaultResolver: Resolver = (hostname) => lookup(hostname, { all: true });

/** Syntax check + DNS resolution; every resolved address must be public. */
export async function assertSafeWebhookUrl(
  raw: string,
  opts: { production?: boolean; resolver?: Resolver } = {},
): Promise<UrlCheckResult> {
  const syntax = checkWebhookUrlSyntax(raw, opts);
  if (!syntax.ok) return syntax;
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return { ok: true };
  try {
    const addresses = await (opts.resolver ?? defaultResolver)(host);
    if (addresses.length === 0) return { ok: false, code: "unresolvable" };
    if (addresses.some((a) => isBlockedAddress(a.address))) return { ok: false, code: "blocked-address" };
    return { ok: true };
  } catch {
    return { ok: false, code: "unresolvable" };
  }
}
