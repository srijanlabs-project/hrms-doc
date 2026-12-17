import { randomBytes, createHmac } from "node:crypto";
import { lookup as dnsLookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { Injectable, Logger } from "@nestjs/common";
import { RequestContextService } from "../platform/context/request-context.service";
import { AppError } from "../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../platform/errors/errors";
import type { CreateWebhookSubscriptionDto } from "./dto/create-webhook-subscription.dto";
import { assertSafeWebhookUrl, isBlockedAddress } from "./outbound-url-guard";
import { WebhookRepository } from "./webhook.repository";

const DELIVERY_TIMEOUT_MS = 5000;
const MAX_RESPONSE_DRAIN_BYTES = 64 * 1024;

/** A subscription as returned to API callers: the signing secret is shown once, at creation, and never again. */
function withoutSecret<T extends { secret: string }>(subscription: T): Omit<T, "secret"> {
  const { secret: _secret, ...rest } = subscription;
  return rest;
}

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-WEBHOOK-001",
    code: "WEBHOOK-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-WEBHOOK-SUBSCRIPTION",
  });
}

function sign(secret: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

/**
 * v1 slice of docs/08-submodule-specifications/27-integration-platform/02-webhooks.md.
 * Collapses webhook_secret_version/webhook_dead_letter into direct fields â€”
 * no secret rotation history, no dead-letter queue or governed backoff, one
 * immediate retry on failure. dispatch() is called from real mutation points
 * (LeaveRequestService.decide(), ExpenseClaimService.decide(),
 * PayrollRunService.approve()) alongside their existing NotificationService
 * calls, the same "retrofit real call sites" pattern used for the Audit
 * engine. Never throws â€” a failing webhook must not break the business
 * operation that triggered it.
 */
@Injectable()
export class WebhookDispatchService {
  private readonly logger = new Logger(WebhookDispatchService.name);

  constructor(
    private readonly repository: WebhookRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateWebhookSubscriptionDto) {
    const { tenantId } = this.requireAuthenticated();
    const check = await assertSafeWebhookUrl(dto.url);
    if (!check.ok) {
      throw new ValidationAppError([{ field: "url", code: "URL_NOT_ALLOWED", message: this.describeUrlRejection(check.code) }]);
    }
    const secret = randomBytes(24).toString("hex");
    // The only response that ever carries the secret — the caller must copy it now.
    return this.repository.create(tenantId, { url: dto.url, eventTypes: dto.eventTypes, secret });
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    const subscriptions = await this.repository.listForTenant(tenantId);
    return subscriptions.map(withoutSecret);
  }

  async listDeliveries(subscriptionId?: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.listDeliveries(tenantId, subscriptionId);
  }

  async disable(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const subscription = await this.repository.findById(tenantId, id);
    if (!subscription) {
      throw new NotFoundAppError("OBJ-WEBHOOK-SUBSCRIPTION", "Webhook subscription not found.");
    }
    return withoutSecret(await this.repository.setActive(tenantId, id, false));
  }

  /** Removes the subscription and, by cascade, its delivery log. */
  async remove(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const subscription = await this.repository.findById(tenantId, id);
    if (!subscription) {
      throw new NotFoundAppError("OBJ-WEBHOOK-SUBSCRIPTION", "Webhook subscription not found.");
    }
    await this.repository.delete(tenantId, id);
    return { removed: true };
  }

  /**
   * Sends one stored delivery's event again to its (still active) subscription and records the result as a
   * new delivery row. Synchronous, one attempt, no retry — the admin is watching for the outcome.
   */
  async redeliver(deliveryId: string) {
    const { tenantId } = this.requireAuthenticated();
    const delivery = await this.repository.findDeliveryById(tenantId, deliveryId);
    if (!delivery) {
      throw new NotFoundAppError("OBJ-WEBHOOK-DELIVERY", "Webhook delivery not found.");
    }
    const subscription = await this.repository.findById(tenantId, delivery.subscriptionId);
    if (!subscription) {
      throw new NotFoundAppError("OBJ-WEBHOOK-SUBSCRIPTION", "Webhook subscription not found.");
    }
    if (!subscription.isActive) {
      throw stateConflict("This webhook is disabled — events are not delivered to it.");
    }
    const payload = (delivery.payload ?? {}) as Record<string, unknown>;
    const body = JSON.stringify({ eventType: delivery.eventType, payload, deliveredAt: new Date().toISOString() });
    const result = await this.attemptDelivery(subscription.url, subscription.secret, body);
    return this.recordAttempt(tenantId, subscription.id, delivery.eventType, payload, result);
  }

  /**
   * Called from other services' real mutation points â€” see this file's top comment for wired call sites.
   * Fire-and-forget: returns immediately and delivers in the background, so a slow or failing
   * subscriber can never delay or fail the business operation that triggered it.
   */
  async dispatch(tenantId: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
    setImmediate(() => {
      this.deliverAll(tenantId, eventType, payload).catch((err) => {
        this.logger.error(`Webhook dispatch for ${eventType} failed: ${err instanceof Error ? err.name : "unknown"}`);
      });
    });
  }

  private async deliverAll(tenantId: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
    let subscriptions;
    try {
      subscriptions = await this.repository.findActiveForEvent(tenantId, eventType);
    } catch (err) {
      this.logger.error(`Failed to look up webhook subscriptions for ${eventType}`, err);
      return;
    }

    for (const subscription of subscriptions) {
      try {
        const body = JSON.stringify({ eventType, payload, deliveredAt: new Date().toISOString() });
        const first = await this.attemptDelivery(subscription.url, subscription.secret, body);
        await this.recordAttempt(tenantId, subscription.id, eventType, payload, first);
        // Never retry a blocked destination.
        if (!first.success && first.error !== "blocked-address" && first.error !== "https-required") {
          const retry = await this.attemptDelivery(subscription.url, subscription.secret, body);
          await this.recordAttempt(tenantId, subscription.id, eventType, payload, retry);
        }
      } catch (err) {
        this.logger.error(`Webhook delivery bookkeeping failed for subscription ${subscription.id}: ${err instanceof Error ? err.name : "unknown"}`);
      }
    }
  }

  private recordAttempt(
    tenantId: string,
    subscriptionId: string,
    eventType: string,
    payload: Record<string, unknown>,
    result: { success: boolean; status?: number; error?: string },
  ) {
    return this.repository.recordDelivery(tenantId, {
      subscriptionId,
      eventType,
      payload: payload as never,
      responseStatus: result.status,
      success: result.success,
      errorMessage: result.error,
    });
  }

  private describeUrlRejection(code: string): string {
    switch (code) {
      case "https-required":
        return "Webhook URLs must use https.";
      case "blocked-address":
        return "Webhook URLs must point to a public internet host (private, loopback, link-local and internal addresses are not allowed).";
      case "unresolvable":
        return "The webhook URL's host could not be resolved.";
      case "credentials-not-allowed":
        return "Webhook URLs must not contain a username or password.";
      default:
        return "Enter a valid webhook URL.";
    }
  }

  /**
   * Re-validates the destination at send time and connects with a DNS lookup that rejects
   * private addresses, so a hostname that resolves differently later (DNS rebinding) is still
   * blocked. Redirects are never followed â€” a 3xx is a failure. Failure reasons are short safe
   * codes; raw network error text is never stored or returned.
   */
  private async attemptDelivery(url: string, secret: string, body: string): Promise<{ success: boolean; status?: number; error?: string }> {
    const check = await assertSafeWebhookUrl(url);
    if (!check.ok) return { success: false, error: check.code };

    return new Promise((resolve) => {
      let settled = false;
      const finish = (r: { success: boolean; status?: number; error?: string }) => {
        if (settled) return;
        settled = true;
        resolve(r);
      };
      try {
        const target = new URL(url);
        const doRequest = target.protocol === "https:" ? httpsRequest : httpRequest;
        const req = doRequest(
          target,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(body),
              "X-Staffsy-Signature": sign(secret, body),
            },
            timeout: DELIVERY_TIMEOUT_MS,
            lookup: (hostname, options, callback) => {
              const cb = callback as (err: NodeJS.ErrnoException | null, address?: unknown, family?: number) => void;
              if (isIP(hostname)) {
                if (isBlockedAddress(hostname)) return cb(new Error("blocked-address") as NodeJS.ErrnoException);
                return cb(null, options.all ? [{ address: hostname, family: isIP(hostname) }] : hostname, isIP(hostname));
              }
              dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
                if (err) return cb(err);
                const list = addresses as { address: string; family: number }[];
                if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
                  return cb(new Error("blocked-address") as NodeJS.ErrnoException);
                }
                if (options.all) return cb(null, list);
                cb(null, list[0].address, list[0].family);
              });
            },
          },
          (res) => {
            const status = res.statusCode ?? 0;
            let drained = 0;
            res.on("data", (chunk: Buffer) => {
              drained += chunk.length;
              if (drained > MAX_RESPONSE_DRAIN_BYTES) res.destroy();
            });
            res.on("error", () => undefined);
            if (status >= 200 && status < 300) return finish({ success: true, status });
            finish({ success: false, status, error: `http-${status}` });
            res.resume();
          },
        );
        const hardTimer = setTimeout(() => {
          req.destroy();
          finish({ success: false, error: "timeout" });
        }, DELIVERY_TIMEOUT_MS + 1000);
        req.on("close", () => clearTimeout(hardTimer));
        req.on("timeout", () => {
          req.destroy();
          finish({ success: false, error: "timeout" });
        });
        req.on("error", (err) => {
          finish({ success: false, error: err.message === "blocked-address" ? "blocked-address" : "delivery-failed" });
        });
        req.end(body);
      } catch {
        finish({ success: false, error: "delivery-failed" });
      }
    });
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
