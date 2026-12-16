import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listBiometricDevices, listBiometricEvents, type BiometricEventStatus } from "../../lib/api/biometric";

const STATUSES: BiometricEventStatus[] = ["Processed", "Duplicate", "UnknownEmployee", "Error"];

const STATUS_TONE: Record<BiometricEventStatus, BadgeTone> = {
  Processed: "positive",
  Duplicate: "neutral",
  UnknownEmployee: "warning",
  Error: "negative",
};

const STATUS_HINT: Record<BiometricEventStatus, string> = {
  Processed: "Recorded as a punch.",
  Duplicate: "Already received — ignored (devices retry pushes).",
  UnknownEmployee: "No Staffsy employee has this employee code. Fix the ID on the terminal or the employee's code.",
  Error: "Could not be processed — see the detail column.",
};

const ROW_TINT: Partial<Record<BiometricEventStatus, string>> = {
  UnknownEmployee: "bg-warning-soft",
  Error: "bg-negative-soft",
};

/** The device-debugging view: everything a terminal pushed, including events that did not become punches. Latest 100 (API cap). */
export function DeviceEventsPanel() {
  const [status, setStatus] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const devices = useQuery({ queryKey: ["biometric-devices"], queryFn: listBiometricDevices });
  const events = useQuery({
    queryKey: ["biometric-events", status, deviceId],
    queryFn: () => listBiometricEvents({ status: status || undefined, deviceId: deviceId || undefined }),
    refetchInterval: 15000,
  });

  const deviceName = (id: string) => devices.data?.find((d) => d.id === id)?.name ?? id.slice(0, 8);

  return (
    <Card
      title="Event Log"
      action={
        <div className="flex items-center gap-2">
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className="input w-48" aria-label="Device">
            <option value="">All devices</option>
            {devices.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input w-44" aria-label="Status">
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void events.refetch()}
            title="Refresh (auto-refreshes every 15 s)"
            aria-label="Refresh"
            className="rounded-lg border border-border p-2 text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <RefreshCw className={`h-4 w-4 ${events.isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>
      }
    >
      {events.isError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load events.</p>}

      {events.data && events.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Event time</th>
                <th className="px-3 py-2 font-medium">Device</th>
                <th className="px-3 py-2 font-medium">Employee no.</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Verify mode</th>
                <th className="px-3 py-2 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody>
              {events.data.map((ev) => (
                <tr key={ev.id} className={`border-b border-border last:border-0 align-top ${ROW_TINT[ev.status] ?? ""}`}>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div>{new Date(ev.eventTime).toLocaleString("en-IN")}</div>
                    <div className="text-xs text-ink-faint" title="When Staffsy received it">
                      received {new Date(ev.createdAt).toLocaleTimeString("en-IN")}
                    </div>
                  </td>
                  <td className="px-3 py-3">{deviceName(ev.deviceId)}</td>
                  <td className="px-3 py-3 font-mono text-xs">{ev.employeeNo}</td>
                  <td className="px-3 py-3">
                    <span title={STATUS_HINT[ev.status]}>
                      <Badge tone={STATUS_TONE[ev.status] ?? "neutral"}>{ev.status}</Badge>
                    </span>
                  </td>
                  <td className="px-3 py-3">{ev.verifyMode ?? <span className="text-ink-faint">—</span>}</td>
                  <td className={`px-3 py-3 ${ev.status === "Error" ? "font-medium text-negative" : ev.status === "UnknownEmployee" ? "text-warning" : "text-ink-muted"}`}>
                    {ev.detail ?? (ev.status === "UnknownEmployee" ? STATUS_HINT.UnknownEmployee : "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {events.data?.length === 0 && (
        <p className="text-sm text-ink-faint">
          {status || deviceId ? "No events match these filters." : "No events received yet. Once a terminal is configured, scans will appear here."}
        </p>
      )}
      {events.data && events.data.length >= 100 && <p className="mt-2 text-xs text-ink-faint">Showing the latest 100 events — filter by device or status to narrow down.</p>}
    </Card>
  );
}
