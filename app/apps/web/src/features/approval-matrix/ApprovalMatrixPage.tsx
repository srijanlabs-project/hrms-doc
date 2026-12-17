import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { AdminGate } from "../../components/AdminGate";
import { ConfirmBody, ErrorBanner, Field, fieldErrorsOf, PrimaryButton, SecondaryButton } from "../../components/FormBits";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import {
  createApprovalMatrixRule,
  deleteApprovalMatrixRule,
  listApprovalMatrixRules,
  updateApprovalMatrixRule,
  MATCH_SCOPES,
  STEP_TYPES,
  WORKFLOW_TYPES,
  type ApprovalMatrixRule,
  type MatchScope,
  type StepType,
  type WorkflowType,
} from "../../lib/api/approval-matrix";
import { listRoleDefinitions } from "../../lib/api/role-catalog";
import { listDesignations, listGrades } from "../../lib/api/org-settings";
import { useAuth } from "../auth/AuthProvider";

const WORKFLOW_LABEL: Record<WorkflowType, string> = { LeaveApproval: "Leave", ExpenseApproval: "Expense" };
const STEP_LABEL: Record<StepType, string> = { DirectManager: "Direct manager", SkipLevelManager: "Skip-level manager", Role: "Role" };
const BUILT_IN_STEP_ROLES = ["hr_ops", "org_admin", "manager"];

function money(n: number): string {
  return `₹${n.toLocaleString("en-IN")}`;
}

function amountBand(rule: ApprovalMatrixRule): string {
  if (rule.workflowType === "LeaveApproval" || (rule.minAmount === null && rule.maxAmount === null)) return "Any amount";
  if (rule.maxAmount === null) return `${money(rule.minAmount ?? 0)} and above`;
  return `${money(rule.minAmount ?? 0)} – under ${money(rule.maxAmount)}`;
}

/** Approval matrix: who approves a leave or expense request, by requester grade/designation and amount band. Org admins can edit and delete rules (steps are locked while requests are mid-approval on a rule). */
export function ApprovalMatrixPage() {
  return (
    <AdminGate what="The Approval Matrix">
      <MatrixBody />
    </AdminGate>
  );
}

function MatrixBody() {
  const rules = useQuery({ queryKey: ["approval-matrix-rules"], queryFn: listApprovalMatrixRules });
  const grades = useQuery({ queryKey: ["grades"], queryFn: listGrades });
  const designations = useQuery({ queryKey: ["designations"], queryFn: listDesignations });
  const roleDefs = useQuery({ queryKey: ["role-catalog", "roles"], queryFn: listRoleDefinitions });
  const { user } = useAuth();
  const canManage = !!user?.roles.includes("org_admin");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ApprovalMatrixRule | null>(null);
  const [deleting, setDeleting] = useState<ApprovalMatrixRule | null>(null);
  const roleOptions = [...new Set([...BUILT_IN_STEP_ROLES, ...(roleDefs.data ?? []).map((r) => r.code)])];

  const scopeName = (r: ApprovalMatrixRule): string => {
    if (r.matchScope === "Tenant") return "Everyone";
    if (r.matchScope === "Grade") return `Grade: ${grades.data?.find((g) => g.id === r.matchScopeId)?.name ?? "unknown"}`;
    return `Designation: ${designations.data?.find((d) => d.id === r.matchScopeId)?.title ?? "unknown"}`;
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Approval Matrix</h1>
          <p className="text-ink-muted">
            Define the approval chain for leave and expense requests. The most specific matching rule is used; with no rule, the default manager chain applies.
          </p>
        </div>
        <PrimaryButton onClick={() => setCreating(true)}>+ New Rule</PrimaryButton>
      </header>

      <Card title={`Rules${rules.data ? ` (${rules.data.length})` : ""}`}>
        {rules.isLoading && <p className="text-ink-faint">Loading rules…</p>}
        {rules.isError && <ErrorBanner error={rules.error} fallback="Could not load approval rules." />}
        {rules.data?.length === 0 && <p className="text-ink-faint">No rules yet — requests follow the default manager chain. Add a rule to customise it.</p>}
        <ul className="space-y-3">
          {rules.data?.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">{WORKFLOW_LABEL[r.workflowType]}</Badge>
                <span className="font-medium">{scopeName(r)}</span>
                <span className="text-xs text-ink-muted">{amountBand(r)}</span>
                {r.status !== "Active" && <Badge>{r.status}</Badge>}
                {canManage && (
                  <span className="ml-auto flex gap-2">
                    <SecondaryButton className="!px-2 !py-1" onClick={() => setEditing(r)}>
                      Edit
                    </SecondaryButton>
                    <SecondaryButton className="!px-2 !py-1 !text-negative" onClick={() => setDeleting(r)}>
                      Delete
                    </SecondaryButton>
                  </span>
                )}
              </div>
              <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                {r.steps.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-1.5">
                    {i > 0 && <ArrowRight className="h-3 w-3 text-ink-faint" />}
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 font-medium text-primary">
                      {s.stepOrder}. {STEP_LABEL[s.stepType]}
                      {s.roleName ? ` (${s.roleName})` : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </Card>

      {(creating || editing) && (
        <RuleModal
          key={editing?.id ?? "new"}
          rule={editing ?? undefined}
          roleOptions={roleOptions}
          grades={(grades.data ?? []).map((g) => ({ id: g.id, name: g.name }))}
          designations={(designations.data ?? []).map((d) => ({ id: d.id, name: d.title }))}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
      {deleting && <DeleteRuleModal rule={deleting} label={`${WORKFLOW_LABEL[deleting.workflowType]} — ${scopeName(deleting)}`} onClose={() => setDeleting(null)} />}
    </div>
  );
}

interface StepDraft {
  stepType: StepType;
  roleName: string;
}

function DeleteRuleModal({ rule, label, onClose }: { rule: ApprovalMatrixRule; label: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteApprovalMatrixRule(rule.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["approval-matrix-rules"] });
      onClose();
    },
  });
  return (
    <Modal title="Delete approval rule" onClose={onClose}>
      <ConfirmBody
        confirmLabel="Delete rule"
        busy={mutation.isPending}
        error={mutation.error}
        onConfirm={() => mutation.mutate()}
        onCancel={onClose}
        message={
          <div className="space-y-2">
            <p>
              Delete the rule <strong>{label}</strong>? New requests will no longer use it; requests that were already decided keep their history.
            </p>
            <p className="text-xs text-ink-faint">A rule that still has requests waiting for approval cannot be deleted — archive it instead (Edit → Status).</p>
          </div>
        }
      />
    </Modal>
  );
}

function RuleModal({
  rule,
  roleOptions,
  grades,
  designations,
  onClose,
}: {
  rule?: ApprovalMatrixRule;
  roleOptions: string[];
  grades: { id: string; name: string }[];
  designations: { id: string; name: string }[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [workflowType, setWorkflowType] = useState<WorkflowType>(rule?.workflowType ?? "LeaveApproval");
  const [matchScope, setMatchScope] = useState<MatchScope>(rule?.matchScope ?? "Tenant");
  const [matchScopeId, setMatchScopeId] = useState(rule?.matchScopeId ?? "");
  const [minAmount, setMinAmount] = useState(rule?.minAmount != null ? String(rule.minAmount) : "");
  const [maxAmount, setMaxAmount] = useState(rule?.maxAmount != null ? String(rule.maxAmount) : "");
  const [status, setStatus] = useState<"Active" | "Archived">(rule?.status === "Archived" ? "Archived" : "Active");
  const [steps, setSteps] = useState<StepDraft[]>(
    rule ? rule.steps.map((s) => ({ stepType: s.stepType, roleName: s.roleName ?? "hr_ops" })) : [{ stepType: "DirectManager", roleName: "hr_ops" }],
  );
  const roles = [...new Set([...roleOptions, ...steps.map((s) => s.roleName)])];

  const scopeOptions = matchScope === "Grade" ? grades : designations;
  const isExpense = workflowType === "ExpenseApproval";
  const min = minAmount.trim() === "" ? undefined : Number(minAmount);
  const max = maxAmount.trim() === "" ? undefined : Number(maxAmount);
  const amountsValid =
    !isExpense || ((min === undefined || (Number.isFinite(min) && min >= 0)) && (max === undefined || (Number.isFinite(max) && max >= 0)) && (min === undefined || max === undefined || max > min));
  const valid = steps.length > 0 && amountsValid && (matchScope === "Tenant" || !!matchScopeId);

  const stepPayload = steps.map((s, i) => ({ stepOrder: i + 1, stepType: s.stepType, roleName: s.stepType === "Role" ? s.roleName : undefined }));
  const stepsChanged = !rule || JSON.stringify(stepPayload.map((s) => [s.stepType, s.roleName ?? null])) !== JSON.stringify(rule.steps.map((s) => [s.stepType, s.roleName]));
  const mutation = useMutation({
    mutationFn: () =>
      rule
        ? updateApprovalMatrixRule(rule.id, {
            matchScope,
            matchScopeId: matchScope === "Tenant" ? null : matchScopeId,
            minAmount: isExpense ? (min ?? null) : null,
            maxAmount: isExpense ? (max ?? null) : null,
            status,
            // Only send steps when they changed, so scope/amount/status edits still work while requests are in flight.
            ...(stepsChanged ? { steps: stepPayload } : {}),
          })
        : createApprovalMatrixRule({
            workflowType,
            matchScope,
            matchScopeId: matchScope === "Tenant" ? undefined : matchScopeId,
            minAmount: isExpense ? min : undefined,
            maxAmount: isExpense ? max : undefined,
            steps: stepPayload,
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["approval-matrix-rules"] });
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);

  return (
    <Modal title={rule ? "Edit Approval Rule" : "New Approval Rule"} onClose={onClose} wide>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Request type" error={fe.workflowType}>
            <select className="input" value={workflowType} disabled={!!rule} onChange={(e) => setWorkflowType(e.target.value as WorkflowType)}>
              {WORKFLOW_TYPES.map((w) => (
                <option key={w} value={w}>
                  {WORKFLOW_LABEL[w]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Applies to" error={fe.matchScope}>
            <select
              className="input"
              value={matchScope}
              onChange={(e) => {
                setMatchScope(e.target.value as MatchScope);
                setMatchScopeId("");
              }}
            >
              {MATCH_SCOPES.map((m) => (
                <option key={m} value={m}>
                  {m === "Tenant" ? "Everyone" : m}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {matchScope !== "Tenant" && (
          <Field label={matchScope} error={fe.matchScopeId}>
            <select className="input" value={matchScopeId} onChange={(e) => setMatchScopeId(e.target.value)} required>
              <option value="">Select…</option>
              {scopeOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {isExpense && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Minimum amount (₹, optional)" error={fe.minAmount}>
              <input inputMode="decimal" className="input" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="0" />
            </Field>
            <Field
              label="Up to, not including (₹, optional)"
              error={fe.maxAmount ?? (!amountsValid ? "Enter valid amounts with the maximum above the minimum." : undefined)}
            >
              <input inputMode="decimal" className="input" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="No upper limit" />
            </Field>
          </div>
        )}

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-medium text-ink-muted">Approval steps (in order)</legend>
          {steps.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="w-5 text-xs font-semibold text-ink-faint">{i + 1}</span>
              <select
                aria-label={`Step ${i + 1} approver`}
                className="input w-auto flex-1"
                value={s.stepType}
                onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, stepType: e.target.value as StepType } : x)))}
              >
                {STEP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {STEP_LABEL[t]}
                  </option>
                ))}
              </select>
              {s.stepType === "Role" && (
                <select
                  aria-label={`Step ${i + 1} role`}
                  className="input w-auto"
                  value={s.roleName}
                  onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, roleName: e.target.value } : x)))}
                >
                  {roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={steps.length === 1}
                onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                className="rounded-lg border border-border px-2 py-1 text-xs text-negative hover:bg-negative-soft disabled:opacity-40"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={steps.length >= 6}
            onClick={() => setSteps([...steps, { stepType: "Role", roleName: "hr_ops" }])}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-canvas disabled:opacity-40"
          >
            + Add step
          </button>
        </fieldset>
        {rule && (
          <Field label="Status" hint="Archive a rule to stop it matching new requests without deleting it.">
            <select className="input w-48" value={status} onChange={(e) => setStatus(e.target.value as "Active" | "Archived")}>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </Field>
        )}
        <p className="text-xs text-ink-faint">
          {rule
            ? "Changing the approval steps is refused while requests are waiting for approval under this rule; scope, amount and status can always be changed."
            : "The most specific matching rule is used when a request is submitted."}
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!valid || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : rule ? "Save Changes" : "Create Rule"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
