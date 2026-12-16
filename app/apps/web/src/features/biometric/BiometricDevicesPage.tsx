import { useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { DeviceEventsPanel } from "./DeviceEventsPanel";
import { DevicesPanel } from "./DevicesPanel";
import { SecretRevealPanel, type SecretReveal } from "./SecretRevealPanel";

const ADMIN_ROLES = ["org_admin", "hr_ops"];

/** HR admin for biometric attendance terminals (Hikvision etc.) that push events to the cloud. */
export function BiometricDevicesPage() {
  const { user } = useAuth();
  const isAdmin = ADMIN_ROLES.some((role) => user?.roles.includes(role));
  // Held only in memory on purpose: the API never returns the secret again.
  const [reveal, setReveal] = useState<SecretReveal | null>(null);

  if (!isAdmin) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        Biometric devices are restricted to HR Operations and Org Admin roles.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Biometric Devices</h1>
        <p className="text-ink-muted">Register face / fingerprint terminals that push attendance events to Staffsy, and debug what they send.</p>
      </header>

      {reveal && <SecretRevealPanel key={reveal.secret} reveal={reveal} onDismiss={() => setReveal(null)} />}
      <DevicesPanel onReveal={setReveal} />
      <DeviceEventsPanel />
    </div>
  );
}
