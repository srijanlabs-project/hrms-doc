import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ScrollText } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, SectionTitle, Sheet, useToast } from "@/ui/kit";
import { SearchField, asArray, errorText } from "./support-kit";
import { storeKey, usePersisted } from "./local-store";

/** GET /org/policies — every non-deleted policy in the tenant (Draft and Archived included), so we filter to Active here. */
interface Policy {
  id: string;
  category: string;
  title: string;
  content: string;
  status: "Draft" | "Active" | "Archived" | string;
  version: number;
  effectiveFrom: string;
  updatedAt: string;
}

/** POST /org/policies/:id/acknowledge → the acknowledgment (the existing one if already acknowledged: it is idempotent). */
interface Acknowledgment {
  id: string;
  orgPolicyId: string;
  acknowledgedName: string;
  acknowledgedAt: string;
}

/** What we remember on this device. The API has no "my acknowledgments" endpoint, so this is how the list knows. */
type AckMap = Record<string, { name: string; at: string }>;

const POLICIES_KEY = ["support", "policies"] as const;

function PolicySheet({ policy, ack, onClose, onAcknowledged }: { policy: Policy | null; ack: AckMap[string] | undefined; onClose: () => void; onAcknowledged: (policyId: string, a: Acknowledgment) => void }) {
  const toast = useToast();
  const { me } = useAuth();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState(false);
  const id = policy?.id;

  useEffect(() => {
    setName("");
    setAgree(false);
    setTouched(false);
  }, [id]);

  const confirm = useMutation({
    mutationFn: () => apiPost<Acknowledgment>(`/org/policies/${id}/acknowledge`, { acknowledgedName: name.trim() }),
    onSuccess: (a) => {
      onAcknowledged(a.orgPolicyId ?? id!, a);
      toast.success("Policy acknowledged. Thank you!");
    },
    onError: (e) => toast.error(errorText(e, "Couldn't record your acknowledgement.")),
  });

  if (!policy) return null;
  const nameError = touched && name.trim().length < 2 ? "Type your full name to sign." : undefined;

  return (
    <Sheet open onClose={onClose} title={policy.title}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="gray">{policy.category}</Badge>
        <Badge tone="gray">Version {policy.version}</Badge>
        <span className="text-[12px] text-muted">Effective {fmtDate(policy.effectiveFrom)}</span>
      </div>

      <article className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{policy.content}</article>

      {ack ? (
        <Notice tone="green" icon={<CheckCircle2 size={18} />}>
          <p className="font-semibold">Acknowledged</p>
          <p className="mt-0.5">Signed as {ack.name} on {fmtDate(ack.at)}.</p>
        </Notice>
      ) : (
        <Card className="space-y-3">
          <p className="text-[15px] font-semibold">Acknowledge this policy</p>
          <label className="flex items-start gap-3 text-[14px] leading-snug">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#6B8F3A]" />
            <span>I have read and understood this policy and agree to follow it.</span>
          </label>
          <Field label="Type your full name to sign" error={nameError} hint={me ? `As on your records: ${me.employee.name}` : undefined}>
            <Input maxLength={160} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} placeholder="Full name" />
          </Field>
          <Button block loading={confirm.isPending} disabled={!agree || name.trim().length < 2} onClick={() => { setTouched(true); confirm.mutate(); }}>
            Acknowledge
          </Button>
          <p className="text-center text-xs text-muted">Already acknowledged on another device? Acknowledging again just confirms your earlier record.</p>
        </Card>
      )}
    </Sheet>
  );
}

export function PoliciesScreen() {
  const { me } = useAuth();
  const [open, setOpen] = useState<Policy | null>(null);
  const [search, setSearch] = useState("");
  const acks = usePersisted<AckMap>(storeKey(me?.employee.id, "policyAcks"), {});

  const q = useQuery({ queryKey: POLICIES_KEY, queryFn: () => apiGet<Policy[]>("/org/policies"), refetchOnMount: "always" });

  const policies = useMemo(() => {
    const term = search.trim().toLowerCase();
    return asArray(q.data)
      .filter((p) => p.status === "Active" && (!term || p.title.toLowerCase().includes(term) || p.category.toLowerCase().includes(term)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [q.data, search]);

  const pending = policies.filter((p) => !acks.value[p.id]);
  const done = policies.filter((p) => acks.value[p.id]);
  const totalActive = asArray(q.data).filter((p) => p.status === "Active").length;

  const record = (policyId: string, a: Acknowledgment) =>
    acks.update((m) => ({ ...m, [policyId]: { name: a.acknowledgedName, at: a.acknowledgedAt } }));

  const row = (p: Policy, acknowledged: boolean) => (
    <ListRow
      key={p.id}
      icon={<ScrollText size={18} />}
      title={p.title}
      subtitle={`${p.category} · v${p.version} · effective ${fmtDate(p.effectiveFrom, { day: "numeric", month: "short", year: "numeric" })}`}
      meta={acknowledged ? <Badge tone="green">Acknowledged ✓</Badge> : <Badge tone="amber">Needs acknowledgement</Badge>}
      onClick={() => setOpen(p)}
    />
  );

  return (
    <Screen title="Company policies" back>
      {q.isLoading || (!!me && !acks.ready) ? (
        <LoadingList rows={4} />
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : totalActive === 0 ? (
        <EmptyState icon={<ScrollText size={26} />} title="No policies published" hint="When your company publishes a policy you need to read, it will show up here." />
      ) : (
        <>
          {pending.length > 0 && !search && <Notice tone="amber">{pending.length === 1 ? "1 policy needs" : `${pending.length} policies need`} your acknowledgement. Open each one, read it and sign.</Notice>}
          {totalActive > 5 && <SearchField value={search} onChange={setSearch} placeholder="Search policies" />}
          {policies.length === 0 ? (
            <EmptyState title="No matching policies" hint="Try a different word." />
          ) : (
            <>
              {pending.length > 0 && (
                <>
                  <SectionTitle>Needs your acknowledgement ({pending.length})</SectionTitle>
                  <ListCard>{pending.map((p) => row(p, false))}</ListCard>
                </>
              )}
              {done.length > 0 && (
                <>
                  <SectionTitle>Acknowledged ({done.length})</SectionTitle>
                  <ListCard>{done.map((p) => row(p, true))}</ListCard>
                </>
              )}
            </>
          )}
        </>
      )}

      <PolicySheet policy={open} ack={open ? acks.value[open.id] : undefined} onClose={() => setOpen(null)} onAcknowledged={record} />
    </Screen>
  );
}
