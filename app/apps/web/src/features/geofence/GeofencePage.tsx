import { useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { FlaggedPunchesPanel } from "./FlaggedPunchesPanel";
import { GeofenceExemptionsPanel } from "./GeofenceExemptionsPanel";
import { GeofencePolicyPanel } from "./GeofencePolicyPanel";
import { GeofenceSitesPanel } from "./GeofenceSitesPanel";

const ADMIN_ROLES = ["org_admin", "hr_ops"];
const TABS = ["Work Sites", "Policy & Exemptions", "Punch Review"] as const;

/** HR admin for mobile-punch geofencing: work-site boundaries, who may punch where, tenant policy, and flagged-punch review. */
export function GeofencePage() {
  const { user } = useAuth();
  const isAdmin = ADMIN_ROLES.some((role) => user?.roles.includes(role));
  const [tab, setTab] = useState<(typeof TABS)[number]>("Work Sites");

  if (!isAdmin) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        Geofencing is restricted to HR Operations and Org Admin roles.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Geofencing</h1>
        <p className="text-ink-muted">Define where employees may punch in from the mobile app, and review punches made elsewhere.</p>
      </header>

      <div className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={
              tab === t
                ? "border-b-2 border-primary px-4 py-2 font-medium text-primary"
                : "px-4 py-2 font-medium text-ink-muted hover:text-ink"
            }
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Work Sites" && <GeofenceSitesPanel />}
      {tab === "Policy & Exemptions" && (
        <div className="space-y-4">
          <GeofencePolicyPanel />
          <GeofenceExemptionsPanel />
        </div>
      )}
      {tab === "Punch Review" && <FlaggedPunchesPanel />}
    </div>
  );
}
