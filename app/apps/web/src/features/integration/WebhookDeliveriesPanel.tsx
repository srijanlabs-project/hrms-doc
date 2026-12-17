import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { ErrorBanner } from "../../components/FormBits";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import type { WebhookDelivery } from "../../lib/api/types";
import { listWebhookDeliveries, listWebhookSubscriptions, redeliverWebhook } from "../../lib/api/webhooks";
import { describeDeliveryError, hostOf } from "./webhook-util";

const RESULTS = ["All", "Delivered", "Failed"] as const;

/** Admin-only: recent delivery attempts (up to 200, retries included) — the persisted record of events sent to webhooks. A failed or past event can be sent again to its (still active) endpoint. */
export function WebhookDeliveriesPanel({ subscriptionId, onSubscriptionChange }: { subscriptionId: string; onSubscriptionChange: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<(typeof RESULTS)[number]>("All");
  const [notice, setNotice] = useState<{ tone: "positive" | "negative"; text: string } | null>(null);

  const subscriptions = useQuery({ queryKey: ["webhook-subscriptions"], queryFn: listWebhookSubscriptions });
  const deliveries = useQuery({ queryKey: ["webhook-deliveries", subscriptionId], queryFn: () => listWebhookDeliveries(subscriptionId || undefined) });
  const byId = new Map((subscriptions.data ?? []).map((s) => [s.id, s]));

  const redeliver = useMutation({
    mutationFn: (id: string) => redeliverWebhook(id),
    onSuccess: (d) => {
      setNotice(
        d.success
          ? { tone: "positive", text: "Event sent again and the endpoint accepted it." }
          : { tone: "negative", text: `Event sent again but it failed. ${describeDeliveryError(d.errorMessage) ?? ""}` },
      );
      void queryClient.invalidateQueries({ queryKey: ["webhook-deliveries"] });
    },
    onError: () => setNotice(null),
  });

  const rows = (deliveries.data ?? []).filter((d) => result === "All" || (result === "Delivered") === d.success);

  return (
    <Card
      title="Delivery Log"
      action={
        <button
          type="button"
          onClick={() => void deliveries.refetch()}
          disabled={deliveries.isFetching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-canvas disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${deliveries.isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Webhook</span>
          <select value={subscriptionId} onChange={(e) => onSubscriptionChange(e.target.value)} className="input w-64 max-w-full">
            <option value="">All webhooks</option>
            {subscriptions.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {hostOf(s.url)}
                {s.isActive ? "" : " (disabled)"}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Result</span>
          <select value={result} onChange={(e) => setResult(e.target.value as typeof result)} className="input w-36">
            {RESULTS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      {notice && (
        <p role="status" className={`mb-3 rounded-lg px-3 py-2 ${notice.tone === "positive" ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative"}`}>
          {notice.text}
        </p>
      )}
      <ErrorBanner error={redeliver.error} />
      {deliveries.isLoading && <p className="text-ink-muted">Loading deliveries…</p>}
      {deliveries.isError && <ErrorBanner error={deliveries.error} fallback="Could not load the delivery log." />}

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Event</th>
                <th className="px-3 py-2 font-medium">Endpoint</th>
                <th className="px-3 py-2 font-medium">Result</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <DeliveryRow key={d.id} delivery={d} endpoint={byId.get(d.subscriptionId)} onRedeliver={() => { setNotice(null); redeliver.mutate(d.id); }} busy={redeliver.isPending && redeliver.variables === d.id} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {deliveries.data && rows.length === 0 && (
        <p className="text-ink-muted">{deliveries.data.length === 0 ? "No deliveries yet. They appear here when an approved leave, expense or payroll event matches a webhook." : "No deliveries match this filter."}</p>
      )}
    </Card>
  );
}

function DeliveryRow({
  delivery: d,
  endpoint,
  onRedeliver,
  busy,
}: {
  delivery: WebhookDelivery;
  endpoint: { url: string; isActive: boolean } | undefined;
  onRedeliver: () => void;
  busy: boolean;
}) {
  const reason = describeDeliveryError(d.errorMessage);
  return (
    <tr className="border-b border-border align-top last:border-0">
      <td className="px-3 py-3 whitespace-nowrap text-xs text-ink-muted">{new Date(d.attemptedAt).toLocaleString("en-IN")}</td>
      <td className="px-3 py-3 font-mono text-xs">{d.eventType}</td>
      <td className="min-w-28 break-words px-3 py-3 text-xs">{endpoint ? hostOf(endpoint.url) : "—"}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={d.success ? "positive" : "negative"}>{d.success ? "Delivered" : "Failed"}</Badge>
          {d.responseStatus != null && <span className="text-xs text-ink-faint">HTTP {d.responseStatus}</span>}
        </div>
        {reason && <div className="mt-1 text-xs text-negative">{reason}</div>}
      </td>
      <td className="px-3 py-3 text-right whitespace-nowrap">
        <button
          type="button"
          disabled={busy || !endpoint?.isActive}
          title={endpoint?.isActive ? "Send this event to the endpoint again" : "The webhook is disabled or deleted"}
          onClick={onRedeliver}
          className="text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:text-ink-faint disabled:no-underline"
        >
          {busy ? "Sending…" : "Redeliver"}
        </button>
      </td>
    </tr>
  );
}

