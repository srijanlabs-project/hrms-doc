import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Modal } from "../../components/ui/Modal";
import { listEmployees } from "../../lib/api/employees";
import { getGeofenceAssignments, setGeofenceAssignments, type GeoFence } from "../../lib/api/geofence";
import { ApiError } from "../../lib/api/http";
import { EmployeePicker } from "./EmployeePicker";

/** Who may punch at this site. Empty = nobody is restricted to it, so everyone not restricted elsewhere may use any active site. */
export function GeofenceAssignmentsModal({ fence, onClose }: { fence: GeoFence; onClose: () => void }) {
  const queryClient = useQueryClient();
  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });
  const assignments = useQuery({ queryKey: ["geofence-assignments", fence.id], queryFn: () => getGeofenceAssignments(fence.id) });
  const [selected, setSelected] = useState<string[] | null>(null);

  useEffect(() => {
    if (assignments.data && selected === null) setSelected(assignments.data.employeeIds);
  }, [assignments.data, selected]);

  const mutation = useMutation({
    mutationFn: () => setGeofenceAssignments(fence.id, selected ?? []),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["geofences"] });
      void queryClient.invalidateQueries({ queryKey: ["geofence-assignments", fence.id] });
      onClose();
    },
  });

  const loading = employees.isLoading || assignments.isLoading || selected === null;

  return (
    <Modal title={`Assigned employees — ${fence.name}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
          <span className="font-semibold">How assignment works:</span> an employee with <em>no</em> site assignments may punch at any active site. Once an
          employee is assigned to one or more sites, they can punch only at those. Leave this list empty to keep this site open to everyone who isn't
          restricted elsewhere.
        </p>
        {mutation.error instanceof ApiError && <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">{mutation.error.message}</p>}
        {loading ? (
          <p className="text-ink-faint">Loading…</p>
        ) : (
          <EmployeePicker employees={employees.data ?? []} selectedIds={selected ?? []} onChange={setSelected} />
        )}
        {selected !== null && selected.length === 0 && !loading && (
          <p className="text-xs text-ink-muted">No one assigned — any employee may punch here (subject to their other assignments).</p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || mutation.isPending}
            onClick={() => mutation.mutate()}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : "Save Assignments"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
