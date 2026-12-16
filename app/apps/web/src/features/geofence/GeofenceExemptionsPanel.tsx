import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { listEmployees } from "../../lib/api/employees";
import { ApiError } from "../../lib/api/http";
import { addGeofenceExemption, listGeofenceExemptions, removeGeofenceExemption } from "../../lib/api/geofence";
import { EmployeePicker } from "./EmployeePicker";

/** Field / remote staff who may punch from anywhere. Their location is still recorded — it's just never enforced. */
export function GeofenceExemptionsPanel() {
  const queryClient = useQueryClient();
  const exemptions = useQuery({ queryKey: ["geofence-exemptions"], queryFn: listGeofenceExemptions });
  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["geofence-exemptions"] });
  const addMutation = useMutation({
    mutationFn: () => addGeofenceExemption(picked[0], reason.trim()),
    onSuccess: () => {
      setPicked([]);
      setReason("");
      void invalidate();
    },
  });
  const removeMutation = useMutation({ mutationFn: (employeeId: string) => removeGeofenceExemption(employeeId), onSuccess: invalidate });
  const errorMessage = [addMutation, removeMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  const exemptIds = new Set(exemptions.data?.map((e) => e.employeeId));
  const candidates = (employees.data ?? []).filter((e) => !exemptIds.has(e.id));

  return (
    <Card title="Exemptions — field & remote staff">
      <p className="mb-3 text-ink-muted">
        Exempt employees can punch from anywhere; their location is still recorded and shown in Punch Review, but never blocked or flagged as outside the site.
      </p>
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}

      <form
        className="mb-4 grid gap-3 border-b border-border pb-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (picked.length) addMutation.mutate();
        }}
      >
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-muted">Employee</span>
          <EmployeePicker employees={candidates} selectedIds={picked} onChange={setPicked} single />
        </div>
        <div className="flex flex-col">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Reason (optional)</span>
            <input
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Field sales — travels between client sites"
              className="input"
            />
          </label>
          <div className="mt-auto pt-3">
            <button
              type="submit"
              disabled={!picked.length || addMutation.isPending}
              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {addMutation.isPending ? "Adding…" : "Add Exemption"}
            </button>
          </div>
        </div>
      </form>

      <ul className="space-y-2">
        {exemptions.data?.map((x) => (
          <li key={x.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
            <span>
              <span className="font-medium">{x.employee.legalName}</span>{" "}
              <span className="font-mono text-xs text-ink-muted">{x.employee.employeeCode}</span>
              {x.reason && <span className="ml-2 text-ink-muted">— {x.reason}</span>}
            </span>
            <button
              type="button"
              disabled={removeMutation.isPending}
              onClick={() => removeMutation.mutate(x.employeeId)}
              className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
            >
              Remove
            </button>
          </li>
        ))}
        {exemptions.data?.length === 0 && <p className="text-sm text-ink-faint">No exemptions — everyone is subject to the geofence policy.</p>}
      </ul>
    </Card>
  );
}
