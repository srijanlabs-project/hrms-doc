import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmBody, ErrorBanner, Field, fieldErrorsOf, PrimaryButton, SecondaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import { ABAC_OPERATORS, createAbacRule, deleteAbacRule, listAbacRules, type AbacEffect, type AbacOperator, type AbacRule } from "../../../lib/api/abac-rules";

/** Attribute-based rules catalog (e.g. "Document.sensitivity Equals Confidential → Deny"). Reference only: no guard evaluates these yet. */
export function AbacRulesPanel() {
  const rules = useQuery({ queryKey: ["abac-rules"], queryFn: listAbacRules });
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<AbacRule | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-(--radius-card) border border-border bg-surface p-4 text-ink-muted">
        <p className="font-semibold text-ink">Attribute rules are documentation, not enforcement (yet)</p>
        <p className="mt-1">
          These rules describe conditions on resource attributes (for example, who may see Confidential documents). Saving one records the policy for
          reviewers; it does <strong>not</strong> change what any user can do today.
        </p>
      </div>
      <Card title={`Attribute Rules${rules.data ? ` (${rules.data.length})` : ""}`} action={<PrimaryButton onClick={() => setCreating(true)}>+ Add Rule</PrimaryButton>}>
        {rules.isLoading && <p className="text-ink-faint">Loading rules…</p>}
        {rules.isError && <ErrorBanner error={rules.error} fallback="Could not load attribute rules." />}
        {rules.data?.length === 0 && <p className="text-ink-faint">No attribute rules defined.</p>}
        {rules.data && rules.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-border text-xs uppercase text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-medium">Rule</th>
                  <th className="px-3 py-2 font-medium">Condition</th>
                  <th className="px-3 py-2 font-medium">Effect</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rules.data.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2.5 font-medium">
                      {r.name} {r.isSystemRule && <Badge tone="info">System</Badge>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">
                      {r.resourceType}.{r.attribute} <span className="text-ink-muted">{r.operator}</span> {r.value}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={r.effect === "Allow" ? "positive" : "negative"}>{r.effect}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!r.isSystemRule && (
                        <SecondaryButton className="!px-2 !py-1 !text-negative" onClick={() => setDeleting(r)}>
                          Delete
                        </SecondaryButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {creating && <RuleModal onClose={() => setCreating(false)} />}
      {deleting && <DeleteModal rule={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function RuleModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [resourceType, setResourceType] = useState("");
  const [attribute, setAttribute] = useState("");
  const [operator, setOperator] = useState<AbacOperator>("Equals");
  const [value, setValue] = useState("");
  const [effect, setEffect] = useState<AbacEffect>("Allow");
  const mutation = useMutation({
    mutationFn: () => createAbacRule({ name: name.trim(), resourceType: resourceType.trim(), attribute: attribute.trim(), operator, value: value.trim(), effect }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["abac-rules"] });
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);
  return (
    <Modal title="Add Attribute Rule" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <Field label="Name" error={fe.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Confidential documents: HR only" className="input" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Resource type" error={fe.resourceType}>
            <input required maxLength={120} value={resourceType} onChange={(e) => setResourceType(e.target.value)} placeholder="Document" className="input" />
          </Field>
          <Field label="Attribute" error={fe.attribute}>
            <input required maxLength={120} value={attribute} onChange={(e) => setAttribute(e.target.value)} placeholder="sensitivity" className="input" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Field label="Operator" error={fe.operator}>
            <select className="input" value={operator} onChange={(e) => setOperator(e.target.value as AbacOperator)}>
              {ABAC_OPERATORS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </Field>
          <Field label="Value" hint={operator === "In" ? "Comma-separated list." : undefined} error={fe.value}>
            <input required maxLength={500} value={value} onChange={(e) => setValue(e.target.value)} className="input" />
          </Field>
        </div>
        <Field label="Effect" error={fe.effect}>
          <select className="input" value={effect} onChange={(e) => setEffect(e.target.value as AbacEffect)}>
            <option>Allow</option>
            <option>Deny</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || !resourceType.trim() || !attribute.trim() || !value.trim() || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : "Add Rule"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteModal({ rule, onClose }: { rule: AbacRule; onClose: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteAbacRule(rule.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["abac-rules"] });
      onClose();
    },
  });
  return (
    <Modal title="Delete rule" onClose={onClose}>
      <ConfirmBody
        confirmLabel="Delete rule"
        busy={mutation.isPending}
        error={mutation.error}
        onCancel={onClose}
        onConfirm={() => mutation.mutate()}
        message={
          <>
            Delete <strong>{rule.name}</strong>? This cannot be undone.
          </>
        }
      />
    </Modal>
  );
}
