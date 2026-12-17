import type { WebhookDelivery } from "../../lib/api/types";

/** Plain-language reason for a failed delivery. The API stores short codes only (never raw network error text). */
export function describeDeliveryError(code: string | null): string | null {
  if (!code) return null;
  const http = /^http-(\d{3})$/.exec(code);
  if (http) return `The endpoint answered HTTP ${http[1]}.`;
  switch (code) {
    case "blocked-address":
      return "Blocked: the endpoint points at a private or internal address.";
    case "https-required":
      return "Blocked: the endpoint must use https.";
    case "credentials-not-allowed":
      return "Blocked: the endpoint URL must not contain a username or password.";
    case "unresolvable":
      return "The endpoint's host name could not be resolved.";
    case "timeout":
      return "The endpoint did not answer within 5 seconds.";
    case "delivery-failed":
      return "Could not connect to the endpoint.";
    default:
      return code;
  }
}

export function resultLabel(d: Pick<WebhookDelivery, "success">): string {
  return d.success ? "Delivered" : "Failed";
}

/** Host part of a URL for compact display; falls back to the raw string. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
