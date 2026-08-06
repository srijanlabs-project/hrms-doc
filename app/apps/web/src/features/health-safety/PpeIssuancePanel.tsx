import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listEmployees } from "../../lib/api/employees";
import { createPpeIssuance, listPpeIssuances, returnPpeIssuance } from "../../lib/api/health-safety";
import { ApiError } from "../../lib/api/http";
import type { PpeIssuance } from "../../lib/api/types";

const PPE_TYPES: PpeIssuance["ppeType"][] = [
  "Helmet",
  "SafetyGoggles",
  "Gloves",
  "SafetyShoes",
  "HighVisVest",
  "RespiratoryMask",
  "Other",
];

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-IN");
}

/** Admin-managed PPE issuance log — a real hand-off of physical equipment, not self-service. */
export function PpeIssuancePanel() {
  const queryClient = useQueryClient();
  const issuances = useQuery({ queryKey: ["ppe-issuances"], queryFn: () => listPpeIssuances() });
  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });

  const [employeeId, setEmployeeId] = useState("");
  const [ppeType, setPpeType] = useState<PpeIssuance["ppeType"]>("Helmet");
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["ppe-issuances"] });

  const issueMutation = useMutation({
    mutationFn: () => createPpeIssuance({ employeeId, ppeType, issuedAt, expiresAt: expiresAt || undefined }),
    onSuccess: () => {
      setEmployeeId("");
      setIssuedAt("");
      setExpiresAt("");
      invalidate();
    },
  });

  const returnMutation = useMutation({ mutationFn: (id: string) => returnPpeIssuance(id), onSuccess: invalidate });

  const errorMessage = [issueMutation, returnMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  return (
    <Card title="PPE Issuance">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <form
        className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          issueMutation.mutate();
        }}
      >
        <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="input">
          <option value="">Select employee</option>
          {employees.data?.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.legalName} ({emp.employeeCode})
            </option>
          ))}
        </select>
        <select value={ppeType} onChange={(e) => setPpeType(e.target.value as PpeIssuance["ppeType"])} className="input">
          {PPE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input required type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} className="input" />
        <input
          type="date"
          placeholder="Expires"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
          className="input"
        />
        <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
          Issue
        </button>
      </form>

      <ul className="space-y-2">
        {issuances.data?.map((i) => (
          <li key={i.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
            <span>
              <Badge tone="info">{i.ppeType}</Badge> {i.employee.legalName} ({i.employee.employeeCode})
              <span className="ml-2 text-xs text-ink-faint">
                Issued {formatDate(i.issuedAt)}
                {i.expiresAt && ` · Expires ${formatDate(i.expiresAt)}`}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <Badge tone={i.condition === "Good" ? "positive" : i.condition === "Replaced" ? "neutral" : "warning"}>
                {i.condition}
              </Badge>
              {!i.returnedAt && (
                <button
                  onClick={() => returnMutation.mutate(i.id)}
                  className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
                >
                  Mark Returned
                </button>
              )}
            </span>
          </li>
        ))}
        {issuances.data?.length === 0 && <p className="text-sm text-ink-faint">No PPE issued yet.</p>}
      </ul>
    </Card>
  );
}
