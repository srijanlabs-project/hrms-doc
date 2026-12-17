import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ErrorBanner } from "../../components/FormBits";
import { ApiError } from "../../lib/api/http";
import { acknowledgeOrgPolicy, listOrgPolicies } from "../../lib/api/org-settings";
import type { OrgPolicy } from "../../lib/api/types";
import { useAuth } from "../auth/AuthProvider";

/**
 * Company policies for every employee: read the policy text and acknowledge it by typing your full name.
 * Policy text is rendered as plain text (never as HTML). The API returns only Active policies to employees;
 * HR sees every status. Acknowledging again is harmless — the server keeps the first acknowledgment.
 */
export function PoliciesPage() {
  const policies = useQuery({ queryKey: ["org-policies"], queryFn: listOrgPolicies });
  const [openId, setOpenId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, OrgPolicy[]>();
    for (const p of policies.data ?? []) map.set(p.category, [...(map.get(p.category) ?? []), p]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [policies.data]);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Policies</h1>
        <p className="text-ink-muted">Read your company's policies and acknowledge that you have read and understood them.</p>
      </header>

      {policies.isLoading && <p className="text-ink-faint">Loading policies…</p>}
      {policies.isError && <ErrorBanner error={policies.error} fallback="Could not load policies." />}
      {policies.data?.length === 0 && (
        <Card>
          <p className="text-ink-faint">No policies have been published yet.</p>
        </Card>
      )}

      {grouped.map(([category, items]) => (
        <Card key={category} title={category}>
          <ul className="divide-y divide-border">
            {items.map((p) => (
              <PolicyRow key={p.id} policy={p} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function PolicyRow({ policy, open, onToggle }: { policy: OrgPolicy; open: boolean; onToggle: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user?.displayName ?? "");
  const ack = useMutation({
    mutationFn: () => acknowledgeOrgPolicy(policy.id, name.trim()),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["org-policies"] }),
  });
  const done = ack.data;

  return (
    <li className="py-3">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
        <span>
          <span className="font-medium">{policy.title}</span>
          <span className="ml-2 text-xs text-ink-faint">effective {new Date(policy.effectiveFrom).toLocaleDateString("en-IN")}</span>
        </span>
        <span className="flex items-center gap-2">
          {policy.status !== "Active" && <Badge tone="neutral">{policy.status}</Badge>}
          {done && <Badge tone="positive">Acknowledged</Badge>}
          <span className="text-xs font-semibold text-primary">{open ? "Hide" : "Read"}</span>
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="whitespace-pre-wrap rounded-lg bg-canvas p-3 text-ink-muted">{policy.content}</p>
          {policy.status === "Active" && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                ack.mutate();
              }}
            >
              <label className="block min-w-48 flex-1">
                <span className="mb-1 block text-xs font-medium text-ink-muted">Type your full name to acknowledge</span>
                <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className="input" />
              </label>
              <button
                type="submit"
                disabled={!name.trim() || ack.isPending}
                className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                {ack.isPending ? "Saving…" : done ? "Acknowledged" : "I have read and agree"}
              </button>
            </form>
          )}
          {ack.error instanceof ApiError && <ErrorBanner error={ack.error} />}
          {done && <p className="text-xs text-positive">Your acknowledgment is recorded.</p>}
        </div>
      )}
    </li>
  );
}
