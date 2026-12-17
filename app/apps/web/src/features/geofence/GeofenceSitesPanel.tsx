import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { ApiError } from "../../lib/api/http";
import { listGeofences, updateGeofence, type GeoFence } from "../../lib/api/geofence";
import { GeofenceAssignmentsModal } from "./GeofenceAssignmentsModal";
import { FenceMap } from "./FenceMap";
import { GeofenceFormModal } from "./GeofenceFormModal";
import { formatCoord, formatMeters, osmUrl } from "./geofence-util";

/** Work-site list. Sites are never deleted (punches reference them) — deactivate instead. */
export function GeofenceSitesPanel() {
  const queryClient = useQueryClient();
  const fences = useQuery({ queryKey: ["geofences"], queryFn: listGeofences });
  const [editing, setEditing] = useState<GeoFence | "new" | null>(null);
  const [assigning, setAssigning] = useState<GeoFence | null>(null);
  const [mapFor, setMapFor] = useState<GeoFence | null>(null);

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updateGeofence(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["geofences"] }),
  });

  return (
    <Card
      title="Work Sites"
      action={
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
        >
          + Add Site
        </button>
      }
    >
      {toggleMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{toggleMutation.error.message}</p>
      )}
      {fences.isError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load work sites.</p>}

      {fences.data && fences.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Site</th>
                <th className="px-3 py-2 font-medium">Location</th>
                <th className="px-3 py-2 font-medium">Radius</th>
                <th className="px-3 py-2 font-medium">Assigned</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {fences.data.map((f) => (
                <tr key={f.id} className={`border-b border-border last:border-0 ${f.isActive ? "" : "text-ink-faint"}`}>
                  <td className="px-3 py-3 font-medium">{f.name}</td>
                  <td className="px-3 py-3">
                    <a
                      href={osmUrl(f.latitude, f.longitude, f.radiusMeters)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open in OpenStreetMap"
                      className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                    >
                      {formatCoord(f.latitude)}, {formatCoord(f.longitude)} <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                  <td className="px-3 py-3">{formatMeters(f.radiusMeters)}</td>
                  <td className="px-3 py-3">
                    {f._count.assignments > 0 ? (
                      `${f._count.assignments} employee${f._count.assignments === 1 ? "" : "s"}`
                    ) : (
                      <span className="text-ink-muted" title="Nobody is restricted to this site; anyone not restricted elsewhere may use it.">
                        Open to all
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={f.isActive}
                        disabled={toggleMutation.isPending}
                        onChange={(e) => toggleMutation.mutate({ id: f.id, isActive: e.target.checked })}
                      />
                      <Badge tone={f.isActive ? "positive" : "neutral"}>{f.isActive ? "Active" : "Inactive"}</Badge>
                    </label>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setMapFor(f)}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-canvas"
                      >
                        Map
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssigning(f)}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
                      >
                        Assign employees
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(f)}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {fences.data?.length === 0 && (
        <p className="text-sm text-ink-faint">No work sites yet. Add your first office to start checking mobile punches against a location.</p>
      )}

      {editing && <GeofenceFormModal fence={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {assigning && <GeofenceAssignmentsModal fence={assigning} onClose={() => setAssigning(null)} />}
      {mapFor && (
        <Modal title={`${mapFor.name} — map`} onClose={() => setMapFor(null)} wide>
          <FenceMap latitude={mapFor.latitude} longitude={mapFor.longitude} radiusMeters={mapFor.radiusMeters} className="h-80" />
          <p className="mt-2 text-xs text-ink-muted">
            Allowed zone: {formatMeters(mapFor.radiusMeters)} around {formatCoord(mapFor.latitude)}, {formatCoord(mapFor.longitude)}.
          </p>
        </Modal>
      )}
    </Card>
  );
}
