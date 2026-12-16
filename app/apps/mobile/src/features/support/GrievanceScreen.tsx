import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Lock, Plus, Scale, ShieldCheck } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, relativeTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, SectionTitle, Sheet, Skeleton, Textarea } from "@/ui/kit";
import { SelectInput } from "@/features/leave/fields";
import { DetailRow, asArray, errorText, fieldErrorsOf } from "./support-kit";

/**
 * Confidential grievance cases. Privacy choices on this screen:
 * - nothing typed here is ever persisted on the device (no drafts, no local copies);
 * - query results are dropped from memory as soon as the screen/sheet closes (gcTime 0);
 * - toasts and errors never echo the subject or description.
 */

type CaseType = "Grievance" | "Harassment" | "Discrimination" | "PolicyViolation" | "Other";
type CaseStatus = "Received" | "UnderInvestigation" | "Resolved" | "Closed";

interface GrievanceCase {
  id: string;
  caseType: CaseType | string;
  subject: string;
  description: string;
  status: CaseStatus | string;
  resolutionSummary: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  assignedHandler: { id: string; legalName: string } | null;
}

const TYPES: { value: CaseType; label: string; hint: string }[] = [
  { value: "Grievance", label: "Work-related grievance", hint: "A concern about your work, manager, team or conditions." },
  { value: "Harassment", label: "Harassment", hint: "Unwelcome conduct, bullying or intimidation, including sexual harassment." },
  { value: "Discrimination", label: "Discrimination", hint: "Unfair treatment because of who you are." },
  { value: "PolicyViolation", label: "Policy violation", hint: "Someone breaking a company policy or the code of conduct." },
  { value: "Other", label: "Something else", hint: "Anything else you'd rather raise confidentially." },
];
const typeLabel = (t: string) => TYPES.find((x) => x.value === t)?.label ?? t;

const STEPS: { key: CaseStatus; label: string }[] = [
  { key: "Received", label: "Received" },
  { key: "UnderInvestigation", label: "Under review" },
  { key: "Resolved", label: "Resolved" },
  { key: "Closed", label: "Closed" },
];
const statusLabel = (s: string) => STEPS.find((x) => x.key === s)?.label ?? s;
const statusTone = (s: string): "amber" | "blue" | "green" | "gray" => (s === "Received" ? "amber" : s === "UnderInvestigation" ? "blue" : s === "Resolved" ? "green" : "gray");

const LIST_KEY = ["support", "grievance"] as const;
const SUBJECT_MAX = 150;
const DESC_MAX = 4000;

function ConfidentialityNotice() {
  return (
    <Notice tone="green" icon={<ShieldCheck size={18} />}>
      <p className="font-semibold">Your case is confidential</p>
      <p className="mt-0.5">Only HR's employee-relations team can open it. Your manager, your colleagues and the general helpdesk can't see it. HR is notified that a case exists, but not what you wrote.</p>
    </Notice>
  );
}

/* --------------------------------- raise --------------------------------- */

function RaiseCaseSheet({ open, onClose, onSubmitted }: { open: boolean; onClose: () => void; onSubmitted: (id: string) => void }) {
  const qc = useQueryClient();
  const [caseType, setCaseType] = useState<CaseType>("Grievance");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<{ subject?: string; description?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  // Never keep what the user typed after the sheet closes.
  useEffect(() => {
    if (open) return;
    setCaseType("Grievance");
    setSubject("");
    setDescription("");
    setErrors({});
    setFormError(null);
    setSent(null);
  }, [open]);

  const submit = useMutation({
    mutationFn: () => apiPost<GrievanceCase>("/helpdesk/grievance-cases", { caseType, subject: subject.trim(), description: description.trim() }),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: LIST_KEY });
      setSubject("");
      setDescription("");
      setSent(c.id);
    },
    onError: (e) => {
      setErrors((prev) => ({ ...prev, ...fieldErrorsOf(e) }));
      setFormError(errorText(e, "Couldn't submit your case. Nothing was sent. Please try again."));
    },
  });

  const onSubmit = () => {
    setFormError(null);
    const next: typeof errors = {};
    if (!subject.trim()) next.subject = "Add a short subject.";
    if (!description.trim()) next.description = "Describe what happened so HR can help.";
    setErrors(next);
    if (Object.keys(next).length) return;
    submit.mutate();
  };

  return (
    <Sheet open={open} onClose={onClose} title={sent ? "Case submitted" : "Raise a confidential case"}>
      {sent ? (
        <>
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 size={30} /></span>
            <p className="text-[17px] font-semibold">Thank you for speaking up</p>
            <p className="max-w-72 text-[13px] text-muted">HR's employee-relations team has been told. A handler will be assigned and you can follow progress here.</p>
            <p className="text-[12px] text-muted">Reference: {sent.slice(0, 8).toUpperCase()}</p>
          </div>
          <Button block onClick={() => { const id = sent; onClose(); onSubmitted(id); }}>View my case</Button>
        </>
      ) : (
        <>
          <ConfidentialityNotice />
          {formError && <Notice tone="red">{formError}</Notice>}
          <Field label="What is this about?" hint={TYPES.find((t) => t.value === caseType)?.hint}>
            <SelectInput value={caseType} onChange={(e) => setCaseType(e.target.value as CaseType)}>
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </SelectInput>
          </Field>
          <Field label="Subject" error={errors.subject}>
            <Input maxLength={SUBJECT_MAX} autoComplete="off" value={subject} onChange={(e) => { setSubject(e.target.value); setErrors((x) => ({ ...x, subject: undefined })); }} placeholder="A short title for the case" />
          </Field>
          <Field label="What happened?" error={errors.description} hint={`${description.length}/${DESC_MAX}. Include who, when and where if you can.`}>
            <Textarea maxLength={DESC_MAX} autoComplete="off" className="min-h-40" value={description} onChange={(e) => { setDescription(e.target.value); setErrors((x) => ({ ...x, description: undefined })); }} placeholder="Share as much or as little as you're comfortable with." />
          </Field>
          <p className="px-1 text-xs text-muted">Your name is attached to the case so HR can follow up with you. It's visible only to HR.</p>
          <Button block loading={submit.isPending} onClick={onSubmit}><Lock size={16} /> Submit confidentially</Button>
        </>
      )}
    </Sheet>
  );
}

/* --------------------------------- detail --------------------------------- */

function CaseDetailSheet({ caseId, onClose }: { caseId: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: [...LIST_KEY, caseId], queryFn: () => apiGet<GrievanceCase>(`/helpdesk/grievance-cases/${caseId}`), enabled: !!caseId, gcTime: 0 });
  if (!caseId) return null;
  const c = q.data;
  const stepIndex = c ? Math.max(0, STEPS.findIndex((s) => s.key === c.status)) : 0;

  return (
    <Sheet open onClose={onClose} title="Your case">
      {q.isLoading ? (
        <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-32" /></div>
      ) : q.isError || !c ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <Card className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={statusTone(c.status)}>{statusLabel(c.status)}</Badge>
              <Badge tone="gray">{typeLabel(c.caseType)}</Badge>
            </div>
            <p className="text-[17px] font-semibold leading-snug">{c.subject}</p>
            <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink/85">{c.description}</p>
          </Card>

          <ol className="glass space-y-0 rounded-[22px] px-4 py-3" aria-label="Case progress">
            {STEPS.map((s, i) => {
              const reached = i <= stepIndex;
              return (
                <li key={s.key} className="flex items-center gap-3 py-1.5 text-[14px]">
                  {reached ? <CheckCircle2 size={20} className="shrink-0 text-brand-600" /> : <Circle size={20} className="shrink-0 text-slate-300" />}
                  <span className={reached ? "font-medium" : "text-muted"}>{s.label}</span>
                  {i === stepIndex && <span className="ml-auto text-[12px] text-muted">current</span>}
                </li>
              );
            })}
          </ol>

          {c.resolutionSummary && (
            <Notice tone="green"><span className="font-semibold">Outcome from HR: </span>{c.resolutionSummary}</Notice>
          )}
          <div className="divide-y divide-line/70">
            <DetailRow label="Submitted">{fmtDate(c.createdAt)}</DetailRow>
            <DetailRow label="Handled by">{c.assignedHandler?.legalName ?? "Awaiting a handler"}</DetailRow>
            {c.resolvedAt && <DetailRow label="Resolved">{fmtDate(c.resolvedAt)}</DetailRow>}
            {c.closedAt && <DetailRow label="Closed">{fmtDate(c.closedAt)}</DetailRow>}
            <DetailRow label="Reference">{c.id.slice(0, 8).toUpperCase()}</DetailRow>
          </div>
          <p className="text-center text-xs text-muted">Want to add something? Contact HR directly. Cases don't have a reply thread.</p>
        </>
      )}
    </Sheet>
  );
}

/* --------------------------------- screen --------------------------------- */

export function GrievanceScreen() {
  const [raise, setRaise] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({ queryKey: LIST_KEY, queryFn: () => apiGet<GrievanceCase[]>("/helpdesk/grievance-cases/my"), refetchOnMount: "always", gcTime: 0 });
  const cases = [...asArray(q.data)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen title="Grievances" back>
      <ConfidentialityNotice />
      <Button block onClick={() => setRaise(true)}><Plus size={18} /> Raise a confidential case</Button>

      <SectionTitle>My cases</SectionTitle>
      {q.isLoading ? (
        <LoadingList rows={3} />
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : cases.length === 0 ? (
        <EmptyState icon={<Scale size={26} />} title="No cases raised" hint="If something at work isn't right, you can raise it here, privately and safely." />
      ) : (
        <ListCard>
          {cases.map((c) => (
            <ListRow key={c.id} icon={<Lock size={18} />} title={c.subject} subtitle={`${typeLabel(c.caseType)} · ${relativeTime(c.createdAt)}`} meta={<Badge tone={statusTone(c.status)}>{statusLabel(c.status)}</Badge>} onClick={() => setOpenId(c.id)} />
          ))}
        </ListCard>
      )}

      <RaiseCaseSheet open={raise} onClose={() => setRaise(false)} onSubmitted={setOpenId} />
      <CaseDetailSheet caseId={openId} onClose={() => setOpenId(null)} />
    </Screen>
  );
}
