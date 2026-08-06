import { useQuery } from "@tanstack/react-query";
import { listDesignations } from "../../lib/api/org-settings";
import { listDepartments } from "../../lib/api/departments";
import { listGrades } from "../../lib/api/org-settings";
import type { PolicyScope } from "../../lib/api/types";

const SCOPES: PolicyScope[] = ["Tenant", "Grade", "Designation", "Department"];

/**
 * Shared scope/scopeId picker for anything that resolves Tenant/Grade/Designation/
 * Department policies most-specific-wins (LeavePolicy, PerDiemPolicy today).
 * Grade is listed first after Tenant since it's the primary "how much do you get"
 * lever in this system — Designation and Department are finer/secondary levers.
 */
export function PolicyScopePicker({
  scope,
  scopeId,
  onScopeChange,
  onScopeIdChange,
}: {
  scope: PolicyScope;
  scopeId: string;
  onScopeChange: (scope: PolicyScope) => void;
  onScopeIdChange: (scopeId: string) => void;
}) {
  const grades = useQuery({ queryKey: ["grades"], queryFn: listGrades, enabled: scope === "Grade" });
  const designations = useQuery({ queryKey: ["designations"], queryFn: listDesignations, enabled: scope === "Designation" });
  const departments = useQuery({ queryKey: ["departments"], queryFn: listDepartments, enabled: scope === "Department" });

  return (
    <>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-muted">Applies To</span>
        <select
          value={scope}
          onChange={(e) => {
            onScopeChange(e.target.value as PolicyScope);
            onScopeIdChange("");
          }}
          className="input w-40"
        >
          {SCOPES.map((s) => (
            <option key={s} value={s}>
              {s === "Tenant" ? "Whole Company" : s}
            </option>
          ))}
        </select>
      </label>

      {scope === "Grade" && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Grade</span>
          <select required value={scopeId} onChange={(e) => onScopeIdChange(e.target.value)} className="input w-44">
            <option value="">Select grade</option>
            {grades.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.code})
              </option>
            ))}
          </select>
        </label>
      )}

      {scope === "Designation" && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Designation</span>
          <select required value={scopeId} onChange={(e) => onScopeIdChange(e.target.value)} className="input w-44">
            <option value="">Select designation</option>
            {designations.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
      )}

      {scope === "Department" && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Department</span>
          <select required value={scopeId} onChange={(e) => onScopeIdChange(e.target.value)} className="input w-44">
            <option value="">Select department</option>
            {departments.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
