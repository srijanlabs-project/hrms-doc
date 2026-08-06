import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import {
  activateDisasterRecoveryPlan,
  createDisasterRecoveryPlan,
  createReleaseRecord,
  getSystemHealth,
  listBackupRecords,
  listDisasterRecoveryPlans,
  listReleaseRecords,
  recordDisasterRecoveryTest,
  rollbackReleaseRecord,
  runBackupNow,
} from "../../lib/api/ops";
import type { ReleaseRecord } from "../../lib/api/types";
import { useAuth } from "../auth/AuthProvider";
import { BackupRecordRow } from "./BackupRecordRow";

const ADMIN_ROLES = ["org_admin", "hr_ops"];
const ENVIRONMENTS: ReleaseRecord["environment"][] = ["Production", "Staging", "UAT"];

/**
 * W0·E30 DevOps and Operations — bounded to what's real in a single local
 * Postgres instance: a JSON snapshot of core system-of-record tables
 * (org/people/leave/payroll) through the File Storage engine, a restore
 * *preview* (re-validates a snapshot's integrity, not a destructive
 * restore-execute), and a genuine DB-connectivity health check. Release
 * management is an admin-logged deploy ledger (ReleaseRecord) — no real
 * CI/CD pipeline integration exists to drive it automatically.
 */
export function OpsPage() {
  const { user } = useAuth();
  const isAdmin = ADMIN_ROLES.some((role) => user?.roles.includes(role));
  const queryClient = useQueryClient();

  const health = useQuery({ queryKey: ["system-health"], queryFn: getSystemHealth, enabled: isAdmin, refetchInterval: 30_000 });
  const records = useQuery({ queryKey: ["backup-records"], queryFn: listBackupRecords, enabled: isAdmin });
  const releases = useQuery({ queryKey: ["release-records"], queryFn: listReleaseRecords, enabled: isAdmin });

  const runMutation = useMutation({
    mutationFn: runBackupNow,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["backup-records"] }),
  });
  const runError = runMutation.error instanceof ApiError ? runMutation.error.message : undefined;

  const [version, setVersion] = useState("");
  const [environment, setEnvironment] = useState<ReleaseRecord["environment"]>("Production");
  const invalidateReleases = () => void queryClient.invalidateQueries({ queryKey: ["release-records"] });
  const logReleaseMutation = useMutation({
    mutationFn: () => createReleaseRecord({ version, environment }),
    onSuccess: () => {
      setVersion("");
      invalidateReleases();
    },
  });
  const rollbackMutation = useMutation({ mutationFn: (id: string) => rollbackReleaseRecord(id), onSuccess: invalidateReleases });
  const releaseError = [logReleaseMutation, rollbackMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  const drPlans = useQuery({ queryKey: ["dr-plans"], queryFn: listDisasterRecoveryPlans, enabled: isAdmin });
  const [drName, setDrName] = useState("");
  const [rpoHours, setRpoHours] = useState("4");
  const [rtoHours, setRtoHours] = useState("8");
  const [runbookNotes, setRunbookNotes] = useState("");
  const invalidateDr = () => void queryClient.invalidateQueries({ queryKey: ["dr-plans"] });
  const createDrMutation = useMutation({
    mutationFn: () =>
      createDisasterRecoveryPlan({ name: drName, rpoHours: Number(rpoHours), rtoHours: Number(rtoHours), runbookNotes: runbookNotes || undefined }),
    onSuccess: () => {
      setDrName("");
      setRunbookNotes("");
      invalidateDr();
    },
  });
  const activateDrMutation = useMutation({ mutationFn: (id: string) => activateDisasterRecoveryPlan(id), onSuccess: invalidateDr });
  const recordTestMutation = useMutation({ mutationFn: (id: string) => recordDisasterRecoveryTest(id), onSuccess: invalidateDr });
  const drError = [createDrMutation, activateDrMutation, recordTestMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  if (!isAdmin) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        Operations is restricted to HR Operations and Org Admin roles.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Operations</h1>
        <p className="text-ink-muted">System health, backups, and restore-readiness checks.</p>
      </header>

      <Card title="System Health">
        {health.data && (
          <div className="flex items-center gap-3 text-sm">
            <Badge tone={health.data.status === "up" ? "positive" : "negative"}>API {health.data.status}</Badge>
            <Badge tone={health.data.database === "up" ? "positive" : "negative"}>Database {health.data.database}</Badge>
            <span className="text-xs text-ink-faint">Checked {new Date(health.data.time).toLocaleTimeString("en-IN")}</span>
          </div>
        )}
      </Card>

      <Card
        title="Backups"
        action={
          <button
            onClick={() => runMutation.mutate()}
            disabled={runMutation.isPending}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            Run Backup Now
          </button>
        }
      >
        {runError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{runError}</p>}
        <p className="mb-3 text-xs text-ink-faint">
          A JSON snapshot of core system-of-record tables (org structure, people, leave, payroll), also run nightly.
        </p>
        <ul className="space-y-2">
          {records.data?.map((record) => (
            <BackupRecordRow key={record.id} record={record} />
          ))}
          {records.data?.length === 0 && <p className="text-sm text-ink-faint">No backups run yet.</p>}
        </ul>
      </Card>

      <Card title="Releases">
        {releaseError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{releaseError}</p>}
        <form
          className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            logReleaseMutation.mutate();
          }}
        >
          <input
            required
            placeholder="Version (e.g. 2.4.0)"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            className="input"
          />
          <select value={environment} onChange={(e) => setEnvironment(e.target.value as ReleaseRecord["environment"])} className="input">
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
            Log Release
          </button>
        </form>
        <ul className="space-y-2">
          {releases.data?.map((release) => (
            <li key={release.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
              <span>
                <Badge tone={release.status === "Deployed" ? "positive" : release.status === "RolledBack" ? "warning" : "negative"}>
                  {release.status}
                </Badge>{" "}
                {release.version} · {release.environment}{" "}
                <span className="text-xs text-ink-faint">{new Date(release.deployedAt).toLocaleString("en-IN")}</span>
              </span>
              {release.status === "Deployed" && (
                <button
                  onClick={() => rollbackMutation.mutate(release.id)}
                  className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-muted"
                >
                  Roll Back
                </button>
              )}
            </li>
          ))}
          {releases.data?.length === 0 && <p className="text-sm text-ink-faint">No releases logged yet.</p>}
        </ul>
      </Card>

      <Card title="Disaster Recovery">
        <p className="mb-3 text-xs text-ink-faint">
          Readiness planning — RPO/RTO targets and a runbook, not a real automated failover (no multi-region
          infrastructure exists here).
        </p>
        {drError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{drError}</p>}
        <form
          className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            createDrMutation.mutate();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Plan name</span>
            <input required value={drName} onChange={(e) => setDrName(e.target.value)} className="input w-48" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">RPO (hours)</span>
            <input required type="number" min="0" value={rpoHours} onChange={(e) => setRpoHours(e.target.value)} className="input w-20" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">RTO (hours)</span>
            <input required type="number" min="0" value={rtoHours} onChange={(e) => setRtoHours(e.target.value)} className="input w-20" />
          </label>
          <label className="block flex-1 basis-48">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Runbook notes</span>
            <input value={runbookNotes} onChange={(e) => setRunbookNotes(e.target.value)} className="input w-full" />
          </label>
          <button
            type="submit"
            disabled={createDrMutation.isPending}
            className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {createDrMutation.isPending ? "Saving…" : "Create Plan"}
          </button>
        </form>
        <ul className="space-y-2">
          {drPlans.data?.map((plan) => (
            <li key={plan.id} className="rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span>
                  <Badge tone={plan.status === "Active" ? "positive" : "neutral"}>{plan.status}</Badge> {plan.name} ·
                  RPO {plan.rpoHours}h / RTO {plan.rtoHours}h
                </span>
                <span className="flex gap-1">
                  {plan.status === "Draft" && (
                    <button
                      onClick={() => activateDrMutation.mutate(plan.id)}
                      className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-muted"
                    >
                      Activate
                    </button>
                  )}
                  <button
                    onClick={() => recordTestMutation.mutate(plan.id)}
                    className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-muted"
                  >
                    Record Test
                  </button>
                </span>
              </div>
              {plan.runbookNotes && <p className="mt-1 text-xs text-ink-faint">{plan.runbookNotes}</p>}
              {plan.lastTestedAt && (
                <p className="mt-1 text-xs text-ink-faint">Last tested {new Date(plan.lastTestedAt).toLocaleString("en-IN")}</p>
              )}
            </li>
          ))}
          {drPlans.data?.length === 0 && <p className="text-sm text-ink-faint">No disaster-recovery plans yet.</p>}
        </ul>
      </Card>
    </div>
  );
}
