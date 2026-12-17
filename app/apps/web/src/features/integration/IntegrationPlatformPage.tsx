import { useState } from "react";
import { AdminGate } from "../../components/AdminGate";
import { ApiAccessCard } from "./ApiAccessCard";
import { WebhookDeliveriesPanel } from "./WebhookDeliveriesPanel";
import { WebhookSubscriptionsPanel } from "./WebhookSubscriptionsPanel";

/**
 * Wave 2 W2·E27 Integration Platform — docs/08-submodule-specifications/27-integration-platform/.
 * Outbound webhooks (this page) and the bank-file disbursement export
 * (on the Payroll run detail page) are the two concrete, real slices. ERP,
 * identity-provider, and biometric-device integrations stay deferred — no
 * real external system in this environment to connect to. The webhook
 * delivery log is the only persisted record of events leaving the system
 * (the in-process event bus keeps no store of its own), so it doubles as the
 * "events" view. The GraphQL card is documentation only.
 */
export function IntegrationPlatformPage() {
  const [deliveryFilter, setDeliveryFilter] = useState("");

  return (
    <AdminGate what="Integration platform administration">
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Integrations &amp; Events</h1>
          <p className="text-ink-muted">Send events to external systems with signed webhooks, review what was delivered, and read data through the API.</p>
        </header>

        <WebhookSubscriptionsPanel
          onViewDeliveries={(id) => {
            setDeliveryFilter(id);
            document.getElementById("webhook-delivery-log")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
        <div id="webhook-delivery-log">
          <WebhookDeliveriesPanel subscriptionId={deliveryFilter} onSubscriptionChange={setDeliveryFilter} />
        </div>
        <ApiAccessCard />
      </div>
    </AdminGate>
  );
}
