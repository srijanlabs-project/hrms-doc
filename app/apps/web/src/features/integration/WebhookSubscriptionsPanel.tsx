import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { ConfirmBody, ErrorBanner, Field, PrimaryButton, SecondaryButton, fieldErrorsOf, generalErrorOf } from "../../components/FormBits";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { createWebhookSubscription, deleteWebhookSubscription, disableWebhookSubscription, listWebhookSubscriptions } from "../../lib/api/webhooks";
import type { WebhookSubscription, WebhookSubscriptionCreated } from "../../lib/api/types";
import { CopyButton } from "../biometric/CopyButton";

export const EVENT_TYPES: { value: string; label: string }[] = [
  { value: "*", label: "All events" },
  { value: "leave.request.approved", label: "Leave request approved" },
  { value: "leave.request.rejected", label: "Leave request rejected" },
  { value: "expense.claim.approved", label: "Expense claim approved" },
  { value: "expense.claim.rejected", label: "Expense claim rejected" },
  { value: "payroll.run.approved", label: "Payroll run approved" },
];

/** Admin-only: outbound webhook subscriptions. The signing secret is revealed once, right after creation. */
export function WebhookSubscriptionsPanel({ onViewDeliveries }: { onViewDeliveries: (subscriptionId: string) => void }) {
  const subscriptions = useQuery({ queryKey: ["webhook-subscriptions"], queryFn: listWebhookSubscriptions });
  const [registering, setRegistering] = useState(false);
  const [revealed, setRevealed] = useState<WebhookSubscriptionCreated | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "disable" | "delete"; subscription: WebhookSubscription } | null>(null);

  return (
    <>
      {revealed && <SecretReveal subscription={revealed} onDismiss={() => setRevealed(null)} />}

      <Card title="Webhook Subscriptions" action={<PrimaryButton onClick={() => setRegistering(true)}>+ Register Webhook</PrimaryButton>}>
        {subscriptions.isLoading && <p className="text-ink-muted">Loading webhooks…</p>}
        {subscriptions.isError && <ErrorBanner error={subscriptions.error} fallback="Could not load webhooks." />}
        {subscriptions.data && subscriptions.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-border text-xs uppercase text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-medium">Endpoint</th>
                  <th className="px-3 py-2 font-medium">Events</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {subscriptions.data.map((s) => (
                  <tr key={s.id} className={`border-b border-border last:border-0 ${s.isActive ? "" : "text-ink-faint"}`}>
                    <td className="px-3 py-3">
                      <div className="break-all font-medium">{s.url}</div>
                      <div className="text-xs text-ink-faint">Registered {new Date(s.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {s.eventTypes.map((e) => (
                          <Badge key={e} tone="neutral">
                            {e === "*" ? "All events" : e}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={s.isActive ? "positive" : "neutral"}>{s.isActive ? "Active" : "Disabled"}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <span className="inline-flex gap-3">
                        <button type="button" onClick={() => onViewDeliveries(s.id)} className="text-xs font-semibold text-primary hover:underline">
                          Deliveries
                        </button>
                        {s.isActive && (
                          <button type="button" onClick={() => setConfirm({ kind: "disable", subscription: s })} className="text-xs font-semibold text-warning hover:underline">
                            Disable
                          </button>
                        )}
                        <button type="button" onClick={() => setConfirm({ kind: "delete", subscription: s })} className="text-xs font-semibold text-negative hover:underline">
                          Delete
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {subscriptions.data?.length === 0 && <p className="text-ink-muted">No webhooks registered yet. Register one to push events to an external system.</p>}
        <p className="mt-3 text-xs text-ink-faint">
          Each delivery is a signed POST (header <code className="font-mono">X-Staffsy-Signature: sha256=…</code>, HMAC-SHA256 of the body with the webhook's secret). Secrets are shown once at registration and cannot be viewed again — delete and
          re-register to get a new one.
        </p>
      </Card>

      {registering && (
        <RegisterModal
          onClose={() => setRegistering(false)}
          onCreated={(created) => {
            setRegistering(false);
            setRevealed(created);
          }}
        />
      )}
      {confirm && <ConfirmModal kind={confirm.kind} subscription={confirm.subscription} onClose={() => setConfirm(null)} />}
    </>
  );
}

function SecretReveal({ subscription, onDismiss }: { subscription: WebhookSubscriptionCreated; onDismiss: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <section className="rounded-(--radius-card) border-2 border-warning bg-warning-soft p-5 shadow-(--shadow-raised)" role="alert">
      <header className="mb-3 flex items-start gap-3">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div>
          <h2 className="text-base font-semibold">Webhook registered — copy the signing secret now</h2>
          <p className="text-ink-muted">
            This secret is shown <span className="font-semibold text-ink">only once</span> and cannot be retrieved later. Your endpoint uses it to verify the <code className="font-mono">X-Staffsy-Signature</code> header. If you lose it, delete
            the webhook and register it again.
          </p>
        </div>
      </header>
      <div className="space-y-3 rounded-lg bg-surface p-4">
        <div className="text-xs text-ink-muted">
          Endpoint: <span className="break-all font-medium text-ink">{subscription.url}</span>
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-sm">{subscription.secret}</code>
          <CopyButton value={subscription.secret} label="Copy secret" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have copied the secret and saved it somewhere safe
        </label>
        <PrimaryButton disabled={!saved} onClick={onDismiss} className="px-4 py-2 text-sm">
          Done — hide secret
        </PrimaryButton>
      </div>
    </section>
  );
}

function RegisterModal({ onClose, onCreated }: { onClose: () => void; onCreated: (created: WebhookSubscriptionCreated) => void }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [eventTypes, setEventTypes] = useState<string[]>(["*"]);

  const create = useMutation({
    mutationFn: () => createWebhookSubscription({ url: url.trim(), eventTypes }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["webhook-subscriptions"] });
      onCreated(created);
    },
  });
  const errors = fieldErrorsOf(create.error);
  const general = generalErrorOf(create.error);

  const toggle = (value: string) => setEventTypes((prev) => (prev.includes(value) ? prev.filter((e) => e !== value) : [...prev, value]));

  return (
    <Modal title="Register Webhook" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        {general && (
          <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-negative">
            {general}
          </p>
        )}
        <Field label="Endpoint URL" hint="Must be a public https address. Private, loopback and internal addresses are blocked." error={errors.url}>
          <input required type="url" placeholder="https://your-endpoint.example.com/hook" value={url} onChange={(e) => setUrl(e.target.value)} className="input" />
        </Field>
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-ink-muted">Events</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {EVENT_TYPES.map((e) => (
              <label key={e.value} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={eventTypes.includes(e.value)} onChange={() => toggle(e.value)} />
                <span>
                  {e.label}
                  {e.value !== "*" && <span className="block font-mono text-[11px] text-ink-faint">{e.value}</span>}
                </span>
              </label>
            ))}
          </div>
          {errors.eventTypes && <span className="mt-1 block text-xs text-negative">{errors.eventTypes}</span>}
        </fieldset>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending || eventTypes.length === 0 || !url.trim()}>
            {create.isPending ? "Registering…" : "Register Webhook"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmModal({ kind, subscription, onClose }: { kind: "disable" | "delete"; subscription: WebhookSubscription; onClose: () => void }) {
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: async () => {
      if (kind === "disable") await disableWebhookSubscription(subscription.id);
      else await deleteWebhookSubscription(subscription.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["webhook-subscriptions"] });
      void queryClient.invalidateQueries({ queryKey: ["webhook-deliveries"] });
      onClose();
    },
  });
  return (
    <Modal title={kind === "disable" ? "Disable webhook" : "Delete webhook"} onClose={onClose}>
      <ConfirmBody
        message={
          kind === "disable" ? (
            <>
              Stop sending events to <strong className="break-all">{subscription.url}</strong>? Disabling cannot be undone — to resume, register the webhook again.
            </>
          ) : (
            <>
              Permanently delete <strong className="break-all">{subscription.url}</strong> and its delivery log? Events will no longer be sent there. This cannot be undone.
            </>
          )
        }
        confirmLabel={kind === "disable" ? "Disable webhook" : "Delete webhook"}
        busy={run.isPending}
        error={run.error}
        onConfirm={() => run.mutate()}
        onCancel={onClose}
      />
    </Modal>
  );
}
