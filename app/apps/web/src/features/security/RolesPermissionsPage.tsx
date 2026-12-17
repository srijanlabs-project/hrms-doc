import { useState } from "react";
import { AdminGate } from "../../components/AdminGate";
import { TabStrip } from "../../components/FormBits";
import { AbacRulesPanel } from "./roles/AbacRulesPanel";
import { PermissionsPanel } from "./roles/PermissionsPanel";
import { RolesPanel } from "./roles/RolesPanel";

const TABS = ["Roles", "Permissions", "Attribute Rules"] as const;

/** Governed roles & permissions catalog (security/role-catalog). */
export function RolesPermissionsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Roles");
  return (
    <AdminGate what="Roles & Permissions">
      <div className="space-y-4">
        <header>
          <h1 className="text-2xl font-bold">Roles &amp; Permissions</h1>
          <p className="text-ink-muted">
            Define the permission catalog, group permissions into roles, and see who holds each role. Logins can hold the four built-in roles or any custom role you define here
            (assign them under User Access); the catalog governs actions that routes check by permission code.
          </p>
        </header>
        <TabStrip tabs={TABS} value={tab} onChange={setTab} />
        {tab === "Roles" ? <RolesPanel /> : tab === "Permissions" ? <PermissionsPanel /> : <AbacRulesPanel />}
      </div>
    </AdminGate>
  );
}
