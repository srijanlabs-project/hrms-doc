import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { getGeofencePolicy, setGeofencePolicy, type GeofenceMode } from "../../lib/api/geofence";
import { MODE_DETAILS } from "./geofence-util";

const MODES: GeofenceMode[] = ["Enforce", "Warn", "Off"];

/** Tenant-wide policy for how mobile punch location is treated. */
export function GeofencePolicyPanel() {
  const queryClient = useQueryClient();
  const policy = useQuery({ queryKey: ["geofence-policy"], queryFn: getGeofencePolicy });
  const mutation = useMutation({
    mutationFn: (mode: GeofenceMode) => setGeofencePolicy(mode),
    onSuccess: (data) => queryClient.setQueryData(["geofence-policy"], data),
  });

  const current = mutation.isPending ? mutation.variables : policy.data?.mode;

  return (
    <Card title="Geofence Policy" action={current && <Badge tone={MODE_DETAILS[current].tone}>{MODE_DETAILS[current].label}</Badge>}>
      <p className="mb-3 text-ink-muted">
        Applies to the whole company. It decides what happens when an employee punches from the mobile app outside their allowed work site(s). Biometric
        terminals are fixed to an office and are not location-checked.
      </p>
      {mutation.error instanceof ApiError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{mutation.error.message}</p>}
      {policy.isError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load the current policy.</p>}
      <div className="grid gap-3 md:grid-cols-3">
        {MODES.map((mode) => {
          const d = MODE_DETAILS[mode];
          const active = current === mode;
          return (
            <button
              key={mode}
              type="button"
              disabled={!policy.data || mutation.isPending}
              onClick={() => mode !== policy.data?.mode && mutation.mutate(mode)}
              aria-pressed={active}
              className={`rounded-lg border p-4 text-left disabled:opacity-60 ${
                active ? "border-primary bg-primary-soft" : "border-border hover:border-primary"
              }`}
            >
              <div className={`font-semibold ${active ? "text-primary" : ""}`}>{d.label}</div>
              <div className="mt-1 text-xs font-medium">{d.summary}</div>
              <p className="mt-2 text-xs text-ink-muted">{d.detail}</p>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
