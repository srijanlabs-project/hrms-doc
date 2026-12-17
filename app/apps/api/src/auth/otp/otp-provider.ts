import { randomInt } from "node:crypto";
import { request as httpsRequest } from "node:https";
import { Injectable, Logger } from "@nestjs/common";
import nodemailer from "nodemailer";
import { describeError, maskEmail, maskPhone } from "../../platform/security/log-mask";
import { OTP_TTL_MS } from "../constants";
import {
  type Msg91Config,
  type OtpMode,
  type SmtpConfig,
  parseStaticTenants,
  readMsg91Config,
  readSmtpConfig,
  resolveOtpMode,
} from "./otp-config";

/** Extra, optional facts a provider may need. Existing callers and providers that ignore it keep working. */
export interface OtpSendContext {
  /** Company code the sign-in is for (used for the per-tenant static allow-list). */
  tenantCode?: string;
  /** Resolves the user's mobile number from the linked employee record; only called by SMS providers. */
  lookupMobileNumber?: () => Promise<string | null | undefined>;
}

/**
 * Delivery boundary for OTP codes. `send` generates a code, delivers it to
 * `destination` (email address), and returns the plaintext code so the
 * caller can hash and store it — the verify path (AuthService.verifyOtp)
 * never needs to change when the implementation is swapped. The code is
 * returned to AuthService only for hashing; it must never reach the client
 * (the one exception is the static development provider, see below).
 *
 * Which implementation runs is chosen by `createOtpProvider` from the
 * environment (OTP_PROVIDER, SMTP_*, MSG91_*, STATIC_OTP_TENANTS).
 */
export interface OtpProvider {
  send(destination: string, context?: OtpSendContext): Promise<string>;
  /** True when sign-in codes for this tenant are the fixed development code (so `devOtp` may be echoed in non-production). */
  isStaticFor?(tenantCode: string | undefined): boolean;
}

export const OTP_PROVIDER = Symbol("OTP_PROVIDER");

/** Thrown when no channel can deliver a code to this user; the message is deliberately generic and safe to log. */
export class OtpDeliveryError extends Error {
  constructor(message = "A sign-in code could not be delivered.") {
    super(message);
    this.name = "OtpDeliveryError";
  }
}

/** Random 6-digit code from a CSPRNG (leading zeros kept). */
export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

const EXPIRY_MINUTES = Math.round(OTP_TTL_MS / 60_000);

/**
 * Dev-only: always returns the same fixed code instead of sending anything.
 * Because the code never varies, exposing it in API responses (see
 * AuthService) cannot leak whether a given account exists — an attacker
 * already knows the value.
 */
@Injectable()
export class StaticDevOtpProvider implements OtpProvider {
  static readonly DEV_CODE = "123456";

  private readonly logger = new Logger("StaticDevOtpProvider");

  async send(destination: string): Promise<string> {
    this.logger.warn("[DEV ONLY, NOT FOR UAT] static OTP issued (destination not logged).");
    void destination;
    return StaticDevOtpProvider.DEV_CODE;
  }

  isStaticFor(): boolean {
    return true;
  }
}

/** Minimal slice of a nodemailer transport, so tests can pass a fake. */
export interface MailTransport {
  sendMail(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export function buildSignInEmail(code: string): { subject: string; text: string } {
  return {
    subject: "Your Staffsy sign-in code",
    text: [
      "Staffsy",
      "",
      `Your sign-in code is: ${code}`,
      "",
      `It expires in ${EXPIRY_MINUTES} minutes and can be used once.`,
      "",
      "If you did not request this code, you can ignore this email. Nobody can sign in without it.",
    ].join("\n"),
  };
}

function createSmtpTransport(config: SmtpConfig): MailTransport {
  const timeouts = { connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 10_000 };
  if (config.url) {
    const joiner = config.url.includes("?") ? "&" : "?";
    return nodemailer.createTransport(`${config.url}${joiner}connectionTimeout=5000&greetingTimeout=5000&socketTimeout=10000`);
  }
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
    ...timeouts,
  });
}

/**
 * Emails a random 6-digit code. Delivery runs in the background so a real account and a non-existent one take the
 * same time to answer (otherwise the response time would reveal which emails have accounts); failures are logged
 * with the address masked and never reach the caller.
 */
export class SmtpOtpProvider implements OtpProvider {
  private readonly logger = new Logger("SmtpOtpProvider");
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly config: SmtpConfig,
    private readonly transport: MailTransport = createSmtpTransport(config),
  ) {}

  async send(destination: string): Promise<string> {
    const code = generateOtpCode();
    this.track(this.deliver(destination, code));
    return code;
  }

  /** Delivers one email; resolves (never rejects) and logs failures with the address masked. */
  async deliver(destination: string, code: string): Promise<void> {
    try {
      const { subject, text } = buildSignInEmail(code);
      await this.transport.sendMail({ from: this.config.from, to: destination, subject, text });
    } catch (err) {
      this.logger.error(`Sign-in email to ${maskEmail(destination)} was not delivered: ${describeError(err)}`);
    }
  }

  /** Test hook: resolves once every in-flight delivery finished. */
  async whenIdle(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  private track(delivery: Promise<void>): void {
    this.pending.add(delivery);
    void delivery.finally(() => this.pending.delete(delivery));
  }
}

export interface HttpsPostResult {
  statusCode: number;
  body: string;
}
export type HttpsPost = (url: URL, headers: Record<string, string>, body: string, timeoutMs: number) => Promise<HttpsPostResult>;

const nodeHttpsPost: HttpsPost = (url, headers, body, timeoutMs) =>
  new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      { method: "POST", headers: { ...headers, "content-length": String(Buffer.byteLength(body)) }, timeout: timeoutMs },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          if (data.length < 10_000) data += chunk;
        });
        res.on("end", () => resolve({ statusCode: res.statusCode ?? 0, body: data }));
      },
    );
    req.on("timeout", () => req.destroy(new Error("MSG91 request timed out")));
    req.on("error", reject);
    req.end(body);
  });

/** Digits only; 10-digit national numbers get the default country code. Returns null when it cannot be a phone number. */
export function normalizeMobileNumber(raw: string | null | undefined, defaultCountryCode = "91"): string | null {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length === 10) return `${defaultCountryCode}${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/**
 * MSG91 SMS OTP. The code is generated here (MSG91's `otp` parameter) so AuthService can hash it exactly as before.
 * Needs the user's mobile number from the linked employee record; without one it falls back to the email provider
 * when one is configured, otherwise fails with a generic error. The HTTP call is backgrounded for the same timing
 * reason as SmtpOtpProvider.
 */
export class Msg91OtpProvider implements OtpProvider {
  private readonly logger = new Logger("Msg91OtpProvider");
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly config: Msg91Config,
    private readonly emailFallback?: OtpProvider,
    private readonly post: HttpsPost = nodeHttpsPost,
  ) {}

  async send(destination: string, context?: OtpSendContext): Promise<string> {
    const mobile = normalizeMobileNumber(await context?.lookupMobileNumber?.(), this.config.defaultCountryCode);
    if (!mobile) {
      if (this.emailFallback) return this.emailFallback.send(destination, context);
      this.logger.error("No mobile number on file and no email fallback is configured; sign-in code not sent.");
      throw new OtpDeliveryError();
    }
    const code = generateOtpCode();
    const delivery = this.deliver(mobile, code);
    this.pending.add(delivery);
    void delivery.finally(() => this.pending.delete(delivery));
    return code;
  }

  async deliver(mobile: string, code: string): Promise<void> {
    try {
      const url = new URL("https://control.msg91.com/api/v5/otp");
      url.searchParams.set("template_id", this.config.templateId);
      url.searchParams.set("mobile", mobile);
      url.searchParams.set("otp", code);
      url.searchParams.set("otp_expiry", String(EXPIRY_MINUTES));
      if (this.config.sender) url.searchParams.set("sender", this.config.sender);
      const res = await this.post(url, { authkey: this.config.authKey, "content-type": "application/json", accept: "application/json" }, "{}", 5_000);
      let ok = res.statusCode >= 200 && res.statusCode < 300;
      try {
        const parsed = JSON.parse(res.body) as { type?: string };
        if (parsed.type && parsed.type !== "success") ok = false;
      } catch {
        // Non-JSON body: rely on the status code alone.
      }
      if (!ok) this.logger.error(`MSG91 rejected the sign-in SMS to ${maskPhone(mobile)} (HTTP ${res.statusCode}).`);
    } catch (err) {
      this.logger.error(`Sign-in SMS to ${maskPhone(mobile)} was not delivered: ${describeError(err)}`);
    }
  }

  async whenIdle(): Promise<void> {
    await Promise.all([...this.pending]);
  }
}

/**
 * Chooses the provider per request: tenants on the STATIC_OTP_TENANTS allow-list keep the fixed development code,
 * every other tenant gets real delivery through the configured channel.
 */
export class RoutingOtpProvider implements OtpProvider {
  constructor(
    private readonly channel: OtpProvider,
    private readonly staticProvider: OtpProvider,
    private readonly staticTenants: readonly string[],
    private readonly channelIsStatic: boolean,
  ) {}

  isStaticFor(tenantCode: string | undefined): boolean {
    return this.channelIsStatic || this.staticTenants.includes((tenantCode ?? "").trim().toLowerCase());
  }

  send(destination: string, context?: OtpSendContext): Promise<string> {
    return (this.isStaticFor(context?.tenantCode) ? this.staticProvider : this.channel).send(destination, context);
  }
}

/** Builds the provider for `env`. Throws on an explicit but unconfigured OTP_PROVIDER. */
export function createOtpProvider(env: NodeJS.ProcessEnv = process.env, deps?: { transport?: MailTransport; post?: HttpsPost }): OtpProvider {
  const mode: OtpMode = resolveOtpMode(env);
  const staticProvider = new StaticDevOtpProvider();
  const staticTenants = parseStaticTenants(env.STATIC_OTP_TENANTS);
  if (mode === "static") return new RoutingOtpProvider(staticProvider, staticProvider, staticTenants, true);

  const smtp = readSmtpConfig(env);
  const email = smtp ? new SmtpOtpProvider(smtp, deps?.transport) : undefined;
  if (mode === "smtp") return new RoutingOtpProvider(email as SmtpOtpProvider, staticProvider, staticTenants, false);

  const msg91 = new Msg91OtpProvider(readMsg91Config(env) as Msg91Config, email, deps?.post);
  return new RoutingOtpProvider(msg91, staticProvider, staticTenants, false);
}
