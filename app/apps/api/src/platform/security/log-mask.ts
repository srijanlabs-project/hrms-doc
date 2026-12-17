/** Helpers for keeping personal data and secrets out of logs. Never log the unmasked value. */

/** `alex.carter@globex.example` -> `a***@g***.example`. Anything that is not an address becomes `***`. */
export function maskEmail(value: string | null | undefined): string {
  if (!value) return "***";
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1) return "***";
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return sanitizeForLog(`${local[0]}***@${host[0] ?? ""}***${tld}`, 120);
}

/** `+919876543210` -> `***10` (only the last two digits survive). */
export function maskPhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length < 4 ? "***" : `***${digits.slice(-2)}`;
}

/** Masks a recipient that may be an email address, a phone number, or something else. */
export function maskRecipient(value: string | null | undefined): string {
  if (!value) return "***";
  return value.includes("@") ? maskEmail(value) : maskPhone(value);
}

/** A short, value-free description of an error for logs (class and Prisma/system code, never the message, which can embed data). */
export function describeError(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? `${err.name} (${code})` : err.name;
  }
  return typeof err;
}

/**
 * Makes any value safe to embed in ONE log line: strips CR/LF and every other control character (including ESC, so no
 * ANSI sequences) plus the Unicode line/paragraph separators, so an attacker-supplied value cannot forge extra log
 * records. Long values are truncated. Non-strings are stringified first.
 */
export function sanitizeForLog(value: unknown, maxLength = 200): string {
  const text = typeof value === "string" ? value : value === undefined ? "" : String(value);
  // eslint-disable-next-line no-control-regex
  const cleaned = text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ");
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength)}...` : cleaned;
}

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g,
  /\b(authorization|cookie|set-cookie|x-api-key|x-platform-key|api[_-]?key|password|passwd|secret|token|otp)(["']?\s*[:=]\s*["']?)[^\s,;"'}]+/gi,
];

/** Removes things that look like credentials from free text (bearer tokens, JWTs, `authorization: ...`, `password=...`). */
export function redactSecrets(text: string): string {
  let out = text;
  out = out.replace(SECRET_PATTERNS[0]!, "Bearer [redacted]");
  out = out.replace(SECRET_PATTERNS[1]!, "[redacted-jwt]");
  out = out.replace(SECRET_PATTERNS[2]!, (_m, key: string, sep: string) => `${key}${sep}[redacted]`);
  return out;
}

/**
 * A stack trace that is safe to log: keeps the call frames (what operators need) but never the error MESSAGE of
 * Prisma/driver errors, because those embed the full query arguments, i.e. request bodies. Other messages are
 * truncated, flattened to one line and scrubbed of anything that looks like a credential.
 */
export function safeErrorStack(err: unknown): string | undefined {
  if (!(err instanceof Error)) return undefined;
  const frames = (err.stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at\s/.test(line))
    .slice(0, 40)
    .map((line) => sanitizeForLog(redactSecrets(line), 300));
  const isDataBearing = /^Prisma|^(Query|Connection)Error|^DriverAdapter/.test(err.name) || typeof (err as { clientVersion?: unknown }).clientVersion === "string";
  const header = isDataBearing ? describeError(err) : `${sanitizeForLog(err.name)}: ${sanitizeForLog(redactSecrets(err.message), 300)}`;
  return [header, ...frames].join("\n");
}
