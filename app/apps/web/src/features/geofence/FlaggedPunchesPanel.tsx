import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listEmployees } from "../../lib/api/employees";
import { listPunchesForReview } from "../../lib/api/geofence";
import { FLAG_DETAILS, formatMeters, localIsoDate, osmUrl } from "./geofence-util";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localIsoDate(d);
}

/** HR review of recorded punches, newest first. The API returns at most 200 rows for the chosen range. */
export function FlaggedPunchesPanel() {
  const [from, setFrom] = useState(() => daysAgo(6));
  const [to, setTo] = useState(() => localIsoDate(new Date()));
  const [flaggedOnly, setFlaggedOnly] = useState(true);
  const [employeeId, setEmployeeId] = useState("");

  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });
  const punches = useQuery({
    queryKey: ["punch-review", from, to, flaggedOnly, employeeId],
    queryFn: () => listPunchesForReview({ from, to, flaggedOnly, employeeId: employeeId || undefined }),
    enabled: Boolean(from && to && from <= to),
  });

  return (
    <Card title="Punch Review">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">From</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">To</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Employee</span>
          <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="input w-56">
            <option value="">All employees</option>
            {employees.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.legalName} ({e.employeeCode})
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2">
          <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
          Flagged only
        </label>
      </div>

      {from > to && <p className="mb-2 rounded-lg bg-warning-soft px-3 py-2 text-warning">"From" must be on or before "To".</p>}
      {punches.isError && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load punches.</p>}

      {punches.data && punches.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Employee</th>
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Site</th>
                <th className="px-3 py-2 font-medium">Distance</th>
                <th className="px-3 py-2 font-medium">Flags</th>
                <th className="px-3 py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {punches.data.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0 align-top">
                  <td className="px-3 py-3">
                    <div className="font-medium">{p.employee.legalName}</div>
                    <div className="font-mono text-xs text-ink-muted">{p.employee.employeeCode}</div>
                  </td>
                  <td className="px-3 py-3">
                    <div>{new Date(p.punchedAt).toLocaleString("en-IN")}</div>
                    <Badge tone={p.direction === "In" ? "positive" : "info"}>{p.direction}</Badge>
                  </td>
                  <td className="px-3 py-3">{p.geoFence?.name ?? <span className="text-ink-faint">—</span>}</td>
                  <td className="px-3 py-3">
                    <div className={p.withinFence === false ? "font-medium text-negative" : ""}>{formatMeters(p.distanceMeters)}</div>
                    {p.accuracyMeters !== null && <div className="text-xs text-ink-faint">GPS ±{Math.round(p.accuracyMeters)} m</div>}
                    {p.latitude !== null && p.longitude !== null && (
                      <a
                        href={osmUrl(p.latitude, p.longitude, 60)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        Punch location <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {p.flags.map((flag) => {
                        const d = FLAG_DETAILS[flag];
                        return (
                          <span key={flag} title={d?.hint}>
                            <Badge tone={d?.tone ?? "neutral"}>{d?.label ?? flag}</Badge>
                          </span>
                        );
                      })}
                      {p.flags.length === 0 && <span className="text-ink-faint">—</span>}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {p.source}
                    {p.verifyMode && <span className="text-ink-muted"> · {p.verifyMode}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {punches.data?.length === 0 && (
        <p className="text-sm text-ink-faint">{flaggedOnly ? "No flagged punches in this range." : "No punches in this range."}</p>
      )}
      {punches.data && punches.data.length >= 200 && (
        <p className="mt-2 text-xs text-ink-faint">Showing the latest 200 punches — narrow the date range or pick an employee to see the rest.</p>
      )}
    </Card>
  );
}
