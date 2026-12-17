import { apiRequest } from "./http";
import type { CreateWebhookSubscriptionInput, WebhookDelivery, WebhookSubscription, WebhookSubscriptionCreated } from "./types";

export function listWebhookSubscriptions(): Promise<WebhookSubscription[]> {
  return apiRequest<WebhookSubscription[]>("/integration/webhooks/subscriptions");
}

/** The only response that includes the signing secret — it is never returned again. */
export function createWebhookSubscription(input: CreateWebhookSubscriptionInput): Promise<WebhookSubscriptionCreated> {
  return apiRequest<WebhookSubscriptionCreated>("/integration/webhooks/subscriptions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function disableWebhookSubscription(id: string): Promise<WebhookSubscription> {
  return apiRequest<WebhookSubscription>(`/integration/webhooks/subscriptions/${id}/disable`, { method: "POST" });
}

export function deleteWebhookSubscription(id: string): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>(`/integration/webhooks/subscriptions/${id}`, { method: "DELETE" });
}

export function listWebhookDeliveries(subscriptionId?: string): Promise<WebhookDelivery[]> {
  const query = subscriptionId ? `?subscriptionId=${encodeURIComponent(subscriptionId)}` : "";
  return apiRequest<WebhookDelivery[]>(`/integration/webhooks/deliveries${query}`);
}

export function redeliverWebhook(deliveryId: string): Promise<WebhookDelivery> {
  return apiRequest<WebhookDelivery>(`/integration/webhooks/deliveries/${deliveryId}/redeliver`, { method: "POST" });
}
