/**
 * Pure environment resolution for sign-in code delivery. No Nest, no I/O, so the selection matrix and the
 * production boot policy can be unit-tested directly.
 */
export type OtpMode = "smtp" | "msg91" | "static";

export interface SmtpConfig {
  url?: string;
  host?: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

export interface Msg91Config {
  authKey: string;
  templateId: string;
  sender?: string;
  /** Prefixed to 10-digit national numbers. */
  defaultCountryCode: string;
}

const present = (value: string | undefined): value is string => typeof value === "string" && value.trim().length > 0;

export function readSmtpConfig(env: NodeJS.ProcessEnv): SmtpConfig | null {
  const url = present(env.SMTP_URL) ? env.SMTP_URL.trim() : undefined;
  const host = present(env.SMTP_HOST) ? env.SMTP_HOST.trim() : undefined;
  if (!url && !host) return null;
  const user = present(env.SMTP_USER) ? env.SMTP_USER.trim() : undefined;
  const from = present(env.SMTP_FROM) ? env.SMTP_FROM.trim() : user && user.includes("@") ? user : undefined;
  if (!from) return null;
  const port = Number(env.SMTP_PORT ?? 587);
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
  return { url, host, port: Number.isInteger(port) && port > 0 ? port : 587, secure, user, pass: present(env.SMTP_PASS) ? env.SMTP_PASS : undefined, from };
}

export function readMsg91Config(env: NodeJS.ProcessEnv): Msg91Config | null {
  if (!present(env.MSG91_AUTH_KEY) || !present(env.MSG91_TEMPLATE_ID)) return null;
  return {
    authKey: env.MSG91_AUTH_KEY.trim(),
    templateId: env.MSG91_TEMPLATE_ID.trim(),
    sender: present(env.MSG91_SENDER) ? env.MSG91_SENDER.trim() : undefined,
    defaultCountryCode: (present(env.MSG91_DEFAULT_COUNTRY_CODE) ? env.MSG91_DEFAULT_COUNTRY_CODE : "91").replace(/\D/g, "") || "91",
  };
}

/** Tenants (company codes, lower-cased) that keep the fixed development code even when a real provider is set. */
export function parseStaticTenants(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((code) => code.trim().toLowerCase())
    .filter((code) => code.length > 0);
}

/**
 * The provider every non-allow-listed tenant gets. OTP_PROVIDER wins when set; otherwise smtp when SMTP is
 * configured, else msg91 when MSG91 is configured, else static. An explicit choice that lacks its settings is a
 * configuration error, never a silent downgrade to the static code.
 */
export function resolveOtpMode(env: NodeJS.ProcessEnv): OtpMode {
  const explicit = env.OTP_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit !== "smtp" && explicit !== "msg91" && explicit !== "static") {
      throw new Error(`OTP_PROVIDER must be smtp, msg91 or static (got "${explicit}").`);
    }
    if (explicit === "smtp" && !readSmtpConfig(env)) {
      throw new Error("OTP_PROVIDER=smtp needs SMTP_URL or SMTP_HOST (plus SMTP_FROM or an SMTP_USER that is an address).");
    }
    if (explicit === "msg91" && !readMsg91Config(env)) {
      throw new Error("OTP_PROVIDER=msg91 needs MSG91_AUTH_KEY and MSG91_TEMPLATE_ID.");
    }
    return explicit;
  }
  if (readSmtpConfig(env)) return "smtp";
  if (readMsg91Config(env)) return "msg91";
  return "static";
}

/** Whether `tenantCode` gets the fixed development code under this environment. */
export function usesStaticCodeFor(env: NodeJS.ProcessEnv, tenantCode: string | undefined): boolean {
  if (parseStaticTenants(env.STATIC_OTP_TENANTS).includes((tenantCode ?? "").trim().toLowerCase())) return true;
  return resolveOtpMode(env) === "static";
}
