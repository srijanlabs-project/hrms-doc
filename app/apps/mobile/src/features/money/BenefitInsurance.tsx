import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, CreditCard, FilePlus2, ShieldPlus } from "lucide-react";
import { api, apiBlob, apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, fmtMoney, todayIst } from "@/lib/format";
import { DateInput, SelectInput } from "@/features/leave/fields";
import { Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Sheet, SectionTitle, Skeleton, Textarea, useToast } from "@/ui/kit";
import { LeafMark } from "@/ui/extras";
import { DetailRow, errText, fmtDay, LoadError, numStr, Status } from "./shared";

interface Policy { id: string; policyType: "GMC" | "GPA" | "GTL" | string; insurerName: string; policyNumber: string; sumInsured: number; effectiveFrom: string; effectiveTo: string | null; status: string }
interface InsEnrollment { id: string; policyId: string; enrolledAt: string; status: "Active" | "OptedOut" | string; policy: Policy }
interface InsClaim { id: string; policyId: string; claimAmount: number; incidentDate: string; description: string | null; status: string; settledAmount: number | null; createdAt: string; policy: Policy }
interface GeneratedDoc { id: string; fileId: string }

const POLICY_LABEL: Record<string, string> = { GMC: "Group mediclaim", GPA: "Personal accident", GTL: "Group term life" };
const policyLabel = (t: string) => POLICY_LABEL[t] ?? t;
const maskTail = (v: string) => (v.length <= 4 ? v : `${"•".repeat(Math.min(6, v.length - 4))}${v.slice(-4)}`);

export function InsuranceTab() {
  const { me } = useAuth();
  const enr = useQuery({ queryKey: ["benefits", "ins-enrollments"], queryFn: () => apiGet<InsEnrollment[]>("/compensation-planning/insurance/enrollments/mine"), refetchOnMount: "always" });
  const claims = useQuery({ queryKey: ["benefits", "ins-claims"], queryFn: () => apiGet<InsClaim[]>("/compensation-planning/insurance/claims/mine"), refetchOnMount: "always" });
  const [card, setCard] = useState<InsEnrollment | null>(null);
  const [filing, setFiling] = useState(false);
  const [claim, setClaim] = useState<InsClaim | null>(null);

  if (enr.isLoading || claims.isLoading) return <LoadingList rows={3} />;
  const err = enr.error ?? claims.error;
  if (err) return <LoadError error={err} onRetry={() => { void enr.refetch(); void claims.refetch(); }} />;

  const enrollments = (enr.data ?? []).filter((e) => e.status === "Active");
  const list = [...(claims.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <SectionTitle>My cover</SectionTitle>
      {enrollments.length === 0 ? (
        <EmptyState icon={<ShieldPlus size={26} />} title="No insurance cover yet" hint="Group policies you're enrolled in will show here with your e-card. HR enrolls you when you're eligible." />
      ) : (
        <ul className="space-y-3">
          {enrollments.map((e) => (
            <li key={e.id} className="glass rounded-[22px] p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><ShieldPlus size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold">{policyLabel(e.policy.policyType)}</p>
                  <p className="truncate text-[13px] text-muted">{e.policy.insurerName}</p>
                </div>
                <Status status={e.policy.status === "Active" ? "Active" : e.policy.status} />
              </div>
              <div className="mt-2 divide-y divide-line/70">
                <DetailRow label="Sum insured">{fmtMoney(e.policy.sumInsured)}</DetailRow>
                <DetailRow label="Policy no.">{maskTail(e.policy.policyNumber)}</DetailRow>
              </div>
              <Button block size="sm" variant="secondary" className="mt-2" onClick={() => setCard(e)}><CreditCard size={16} /> View e-card</Button>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle action={enrollments.length > 0 ? <Button size="sm" variant="secondary" onClick={() => setFiling(true)}><FilePlus2 size={16} /> File a claim</Button> : undefined}>Claims</SectionTitle>
      {list.length === 0 ? (
        <p className="rounded-2xl bg-brand-50/70 px-4 py-5 text-center text-[13px] text-muted">{enrollments.length ? "No claims yet. If you or a family member needs treatment, file a claim here." : "You have no claims."}</p>
      ) : (
        <ListCard>
          {list.map((c) => (
            <ListRow
              key={c.id}
              icon={<ShieldPlus size={18} />}
              title={`${policyLabel(c.policy.policyType)} · ${fmtMoney(c.claimAmount)}`}
              subtitle={`Incident ${fmtDay(c.incidentDate)}`}
              meta={<Status status={c.status} />}
              onClick={() => setClaim(c)}
            />
          ))}
        </ListCard>
      )}

      <ECardSheet enrollment={card} employeeName={me?.employee.name ?? ""} employeeCode={me?.employee.code ?? ""} onClose={() => setCard(null)} />
      <Sheet open={filing} onClose={() => setFiling(false)} title="File a claim">
        <ClaimForm enrollments={enrollments} onDone={() => setFiling(false)} />
      </Sheet>
      <ClaimSheet claim={claim} onClose={() => setClaim(null)} />
    </>
  );
}

/* ------------------------------ e-card ------------------------------ */

/** The API renders the card as a plain-text "Label: value" file; pull the fields it adds beyond the enrollment (member, dependents). */
function parseCard(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

function ECardSheet({ enrollment, employeeName, employeeCode, onClose }: { enrollment: InsEnrollment | null; employeeName: string; employeeCode: string; onClose: () => void }) {
  if (!enrollment) return null;
  return (
    <Sheet open onClose={onClose} title="Insurance e-card">
      <ECard enrollment={enrollment} employeeName={employeeName} employeeCode={employeeCode} />
    </Sheet>
  );
}

function ECard({ enrollment, employeeName, employeeCode }: { enrollment: InsEnrollment; employeeName: string; employeeCode: string }) {
  const toast = useToast();
  // POST …/e-card renders a document each time it's called, so cache the result for the session instead of regenerating on every open.
  const q = useQuery({
    queryKey: ["benefits", "ecard", enrollment.id],
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const doc = await apiPost<GeneratedDoc>(`/compensation-planning/insurance/enrollments/${enrollment.id}/e-card`);
      let fields: Record<string, string> = {};
      try {
        fields = parseCard(await (await apiBlob(`/files/${doc.fileId}`)).text());
      } catch {
        /* the card still renders from the enrollment itself */
      }
      return fields;
    },
  });
  const p = enrollment.policy;
  const member = q.data?.Employee ?? (employeeName ? `${employeeName}${employeeCode ? ` (${employeeCode})` : ""}` : "");
  const dependents = q.data?.["Dependents Covered"];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.policyNumber);
      toast.success("Policy number copied");
    } catch {
      toast.error("Couldn't copy. Select the number and copy it manually.");
    }
  };

  if (q.isLoading) return <Skeleton className="h-56 rounded-[22px]" />;
  return (
    <>
      {q.isError && <Notice tone="amber">Couldn't refresh your card from the server. {errText(q.error)} Showing the details we have.</Notice>}
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#6B8F3A] via-[#557a2c] to-[#3F5A22] p-5 text-white shadow-[0_14px_30px_rgba(63,90,34,0.35)]">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 -left-8 h-44 w-44 rounded-full bg-white/5" />
        <div className="relative flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/70">{policyLabel(p.policyType)} · health card</p>
            <p className="mt-0.5 text-[15px] font-semibold">{p.insurerName}</p>
          </div>
          <span className="rounded-xl bg-white/90 p-1.5"><LeafMark size={26} /></span>
        </div>
        <p className="relative mt-6 text-[11px] uppercase tracking-wider text-white/70">Member</p>
        <p className="relative text-[20px] font-bold leading-tight">{member || "—"}</p>
        <p className="relative mt-4 text-[11px] uppercase tracking-wider text-white/70">Policy number</p>
        <p className="relative break-all text-[18px] font-semibold tracking-wider tabular-nums">{p.policyNumber}</p>
        <div className="relative mt-4 grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-white/70">Sum insured</p>
            <p className="font-semibold tabular-nums">{fmtMoney(p.sumInsured)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-white/70">Covered since</p>
            <p className="font-semibold">{fmtDay(enrollment.enrolledAt)}</p>
          </div>
        </div>
        {dependents && (
          <div className="relative mt-4 text-[13px]">
            <p className="text-[11px] uppercase tracking-wider text-white/70">Dependents covered</p>
            <p className="font-medium">{dependents}</p>
          </div>
        )}
      </div>
      <Button block variant="secondary" onClick={() => void copy()}><Copy size={16} /> Copy policy number</Button>
      <p className="text-center text-[12px] text-muted">A reference card generated by your company, not an insurer-issued card. Carry your insurer's card or TPA ID for cashless treatment.</p>
    </>
  );
}

/* ------------------------------ claims ------------------------------ */

function ClaimForm({ enrollments, onDone }: { enrollments: InsEnrollment[]; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [policyId, setPolicyId] = useState(enrollments[0]?.policyId ?? "");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIst());
  const [desc, setDesc] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; date?: string; desc?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const file = useMutation({
    mutationFn: () =>
      api("/compensation-planning/insurance/claims", {
        method: "POST",
        body: JSON.stringify({ policyId, claimAmount: Number(amount), incidentDate: date, ...(desc.trim() ? { description: desc.trim() } : {}) }),
      }),
    onSuccess: () => {
      toast.success("Claim filed. The insurer or HR will update its status.");
      void qc.invalidateQueries({ queryKey: ["benefits", "ins-claims"] });
      onDone();
    },
    onError: (e) => setFormError(errText(e, "Couldn't file the claim. Try again.")),
  });

  const submit = () => {
    setFormError(null);
    const er: typeof errors = {};
    if (!(Number(amount) > 0)) er.amount = "Enter the amount you're claiming.";
    if (!date) er.date = "Pick the date of the incident.";
    else if (date > todayIst()) er.date = "The incident can't be in the future.";
    if (desc.length > 1000) er.desc = "Keep this under 1000 characters.";
    setErrors(er);
    if (Object.keys(er).length) return setFormError("Please fix the highlighted fields.");
    file.mutate();
  };

  return (
    <>
      {formError && <Notice tone="red">{formError}</Notice>}
      <Field label="Policy">
        <SelectInput value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
          {enrollments.map((e) => <option key={e.id} value={e.policyId}>{policyLabel(e.policy.policyType)} · {e.policy.insurerName}</option>)}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Claim amount (₹)" error={errors.amount}>
          <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(numStr(e.target.value)); setErrors((x) => ({ ...x, amount: undefined })); }} placeholder="0" />
        </Field>
        <Field label="Incident date" error={errors.date}>
          <DateInput max={todayIst()} value={date} onChange={(e) => { setDate(e.target.value); setErrors((x) => ({ ...x, date: undefined })); }} />
        </Field>
      </div>
      <Field label="What happened?" error={errors.desc} hint={`${desc.length}/1000`}>
        <Textarea maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Treatment, hospital, who was treated…" />
      </Field>
      <Button block loading={file.isPending} onClick={submit}>Submit claim</Button>
    </>
  );
}

function ClaimSheet({ claim, onClose }: { claim: InsClaim | null; onClose: () => void }) {
  if (!claim) return null;
  return (
    <Sheet open onClose={onClose} title="Insurance claim">
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtMoney(claim.claimAmount)}</p>
          <Status status={claim.status} />
        </div>
        {claim.settledAmount != null && <p className="mt-1 text-[13px] text-muted">Settled: {fmtMoney(claim.settledAmount)}</p>}
      </Card>
      <div className="divide-y divide-line/70">
        <DetailRow label="Policy">{policyLabel(claim.policy.policyType)} · {claim.policy.insurerName}</DetailRow>
        <DetailRow label="Incident date">{fmtDay(claim.incidentDate)}</DetailRow>
        <DetailRow label="Filed">{fmtDate(claim.createdAt)}</DetailRow>
        {claim.description && <DetailRow label="Details">{claim.description}</DetailRow>}
      </div>
    </Sheet>
  );
}
