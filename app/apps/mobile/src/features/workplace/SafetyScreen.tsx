import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Flame, HeartPulse, Phone, PhoneCall, ShieldAlert, ShieldCheck, Siren, Stethoscope, Syringe, Wrench, type LucideIcon } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Field, Input, ListCard, ListRow, Notice, Screen, Sheet, SectionTitle, Textarea, useToast } from "@/ui/kit";
import { Async, dateOnly, DateInput, daysBetween, errMsg, getPath, SelectInput, useGet } from "./shared";

interface EmergencyContact {
  id: string;
  name: string;
  role: string;
  phone: string;
  category: string; // Fire | Medical | Security | Facilities | Other
}

interface Incident {
  id: string;
  incidentDate: string;
  location: string;
  description: string;
  severity: string; // Low | Medium | High | Critical
  status: string; // Reported | UnderReview | Resolved | Closed
  investigationNotes: string | null;
  createdAt: string;
}
type IncidentCreated = Incident & { emergencyContacts?: EmergencyContact[] };

interface HealthRecord {
  id: string;
  type: string;
  recordDate: string;
  provider: string | null;
  notes: string | null;
  nextDueDate: string | null;
}

const SEVERITIES = ["Low", "Medium", "High", "Critical"] as const;
const SEV_TONE: Record<string, "gray" | "amber" | "red"> = { Low: "gray", Medium: "amber", High: "red", Critical: "red" };
const STATUS_LABEL: Record<string, string> = { Reported: "Reported", UnderReview: "Under review", Resolved: "Resolved", Closed: "Closed" };
const STATUS_TONE: Record<string, "amber" | "blue" | "green" | "gray"> = { Reported: "amber", UnderReview: "blue", Resolved: "green", Closed: "gray" };
const CAT_ICON: Record<string, LucideIcon> = { Fire: Flame, Medical: Stethoscope, Security: ShieldAlert, Facilities: Wrench, Other: Phone };

const RECORD_TYPES = [
  { value: "MedicalCheckup", label: "Medical check-up", icon: Stethoscope },
  { value: "Vaccination", label: "Vaccination", icon: Syringe },
  { value: "OccupationalHealthReview", label: "Occupational health review", icon: HeartPulse },
] as const;
const recordType = (v: string) => RECORD_TYPES.find((t) => t.value === v);

/** `tel:` needs digits and a leading +; spaces/dashes/brackets in a stored number are stripped. */
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

function CallRow({ c }: { c: EmergencyContact }) {
  const Icon = CAT_ICON[c.category] ?? Phone;
  return (
    <a href={telHref(c.phone)} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 active:bg-red-50" aria-label={`Call ${c.name}, ${c.role}, ${c.phone}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{c.name}</span>
        <span className="block truncate text-[13px] text-muted">
          {c.role} · {c.phone}
        </span>
      </span>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-600 text-white">
        <PhoneCall size={18} />
      </span>
    </a>
  );
}

/* ------------------------------ emergency card ------------------------------ */

function EmergencyCard() {
  const q = useGet(["workplace", "emergency-contacts"], getPath<EmergencyContact[]>("/health-safety/emergency-contacts"), { staleTime: 5 * 60_000 });
  return (
    <section aria-label="Emergency contacts" className="overflow-hidden rounded-[22px] border border-red-200 bg-red-50/80 shadow-sm">
      <div className="flex items-center gap-3 px-4 pb-2 pt-4">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-600 text-white">
          <Siren size={20} />
        </span>
        <div>
          <h2 className="text-[16px] font-semibold text-red-700">Emergency contacts</h2>
          <p className="text-[12px] text-red-700/80">Tap a contact to call straight away</p>
        </div>
      </div>
      <div className="divide-y divide-red-100 bg-white/70">
        <Async<EmergencyContact[]> query={q} rows={2} forbidden="Emergency contacts aren't available for your role.">
          {(d) => (
            <>
              {d.map((c) => <CallRow key={c.id} c={c} />)}
              <CallRow c={{ id: "national", name: "National emergency number", role: "Police · Fire · Ambulance", phone: "112", category: "Other" }} />
              {d.length === 0 && <p className="px-4 py-3 text-[12px] text-muted">Your company hasn't added site contacts yet.</p>}
            </>
          )}
        </Async>
      </div>
    </section>
  );
}

/* ------------------------------ incidents ------------------------------ */

function ReportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [date, setDate] = useState(todayIst());
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("Medium");
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState<IncidentCreated | null>(null);

  const create = useMutation({
    mutationFn: (body: { incidentDate: string; location: string; description: string; severity: string }) => apiPost<IncidentCreated>("/health-safety/incidents", body),
    onSuccess: (inc) => {
      void qc.invalidateQueries({ queryKey: ["workplace", "incidents"] });
      if (inc.emergencyContacts?.length) setResult(inc);
      else {
        toast.success("Incident reported — the safety team has been notified");
        onClose();
      }
    },
  });

  useEffect(() => {
    if (!open) return;
    setDate(todayIst());
    setLocation("");
    setDescription("");
    setSeverity("Medium");
    setTouched(false);
    setResult(null);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const invalid = !date || date > todayIst() || !location.trim() || !description.trim();
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    create.mutate({ incidentDate: date, location: location.trim(), description: description.trim(), severity });
  };

  if (result) {
    return (
      <Sheet open={open} onClose={onClose} title="Incident reported">
        <div className="flex flex-col items-center gap-2 py-1 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700">
            <CheckCircle2 size={30} />
          </span>
          <p className="text-[15px] font-semibold">Thank you — your report is with the safety team.</p>
        </div>
        <Notice tone="red" icon={<AlertTriangle size={16} />}>
          This is a {result.severity.toLowerCase()}-severity incident. If anyone needs help right now, call:
        </Notice>
        <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">{result.emergencyContacts?.map((c) => <CallRow key={c.id} c={c} />)}</div>
        <Button block onClick={onClose}>Done</Button>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Report an incident">
      <Field label="When did it happen?" error={touched && (!date || date > todayIst()) ? "Pick today or an earlier date" : undefined}>
        <DateInput value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Where?" error={touched && !location.trim() ? "Tell us where it happened" : undefined}>
        <Input value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Floor 2 pantry" />
      </Field>
      <div className="space-y-1.5">
        <span className="text-[13px] font-medium text-ink/80">How serious is it?</span>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Severity">
          {SEVERITIES.map((s) => (
            <button
              key={s}
              role="radio"
              aria-checked={severity === s}
              onClick={() => setSeverity(s)}
              className={`h-11 rounded-xl text-[13px] font-semibold transition ${severity === s ? (s === "High" || s === "Critical" ? "bg-red-600 text-white" : "bg-brand-600 text-white") : "glass text-ink/75"}`}
            >
              {s}
            </button>
          ))}
        </div>
        {(severity === "High" || severity === "Critical") && <p className="text-xs text-red-700">You'll see who to call as soon as you submit.</p>}
      </div>
      <Field label="What happened?" error={touched && !description.trim() ? "Describe what happened" : undefined} hint={`${description.length}/2000`}>
        <Textarea value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} placeholder="What happened, who was involved, any injuries or damage" />
      </Field>
      {create.isError && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>
        Submit report
      </Button>
    </Sheet>
  );
}

function IncidentSheet({ incident, onClose }: { incident: Incident | null; onClose: () => void }) {
  return (
    <Sheet open={!!incident} onClose={onClose} title="Incident report">
      {incident && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SEV_TONE[incident.severity] ?? "gray"}>{incident.severity} severity</Badge>
            <Badge tone={STATUS_TONE[incident.status] ?? "gray"}>{STATUS_LABEL[incident.status] ?? incident.status}</Badge>
          </div>
          <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px] text-[14px]">
            <div className="flex justify-between gap-4 px-4 py-3"><span className="text-muted">Date</span><span className="font-medium">{fmtDate(incident.incidentDate)}</span></div>
            <div className="flex justify-between gap-4 px-4 py-3"><span className="text-muted">Location</span><span className="text-right font-medium">{incident.location}</span></div>
            <div className="px-4 py-3"><p className="text-muted">What you reported</p><p className="mt-1 whitespace-pre-wrap">{incident.description}</p></div>
          </div>
          {incident.investigationNotes && (
            <Notice tone="green" icon={<ShieldCheck size={16} />}>
              <p className="font-semibold">Update from the safety team</p>
              <p className="mt-0.5 whitespace-pre-wrap">{incident.investigationNotes}</p>
            </Notice>
          )}
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------ health records ------------------------------ */

function RecordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState<string>(RECORD_TYPES[0].value);
  const [date, setDate] = useState(todayIst());
  const [provider, setProvider] = useState("");
  const [notes, setNotes] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (body: Record<string, string>) => apiPost("/health-safety/health-records", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "health-records"] });
      toast.success("Health record saved");
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setType(RECORD_TYPES[0].value);
    setDate(todayIst());
    setProvider("");
    setNotes("");
    setNextDue("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const dueBad = !!nextDue && nextDue < date;
  const invalid = !date || dueBad;
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    create.mutate({ type, recordDate: date, ...(provider.trim() ? { provider: provider.trim() } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}), ...(nextDue ? { nextDueDate: nextDue } : {}) });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add health record">
      <Field label="Type">
        <SelectInput value={type} onChange={(e) => setType(e.target.value)}>
          {RECORD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" error={touched && !date ? "Required" : undefined}>
          <DateInput value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Next due (optional)" error={touched && dueBad ? "Before the record date" : undefined}>
          <DateInput value={nextDue} min={date || undefined} onChange={(e) => setNextDue(e.target.value)} />
        </Field>
      </div>
      <Field label="Provider (optional)">
        <Input value={provider} maxLength={120} onChange={(e) => setProvider(e.target.value)} placeholder="Clinic or hospital" />
      </Field>
      <Field label="Notes (optional)" hint={`${notes.length}/1000 · visible to you and HR only`}>
        <Textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {create.isError && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>
        Save record
      </Button>
    </Sheet>
  );
}

function dueTag(nextDue: string | null) {
  if (!nextDue) return null;
  const days = daysBetween(todayIst(), dateOnly(nextDue));
  if (days < 0) return <Badge tone="red">Overdue</Badge>;
  if (days <= 30) return <Badge tone="amber">Due in {days}d</Badge>;
  return null;
}

/* ------------------------------ screen ------------------------------ */

export function SafetyScreen() {
  const [reportOpen, setReportOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [selected, setSelected] = useState<Incident | null>(null);

  const incidents = useGet(["workplace", "incidents", "mine"], getPath<Incident[]>("/health-safety/incidents/mine"));
  const records = useGet(["workplace", "health-records", "mine"], getPath<HealthRecord[]>("/health-safety/health-records/mine"));

  return (
    <Screen title="Health & safety" back>
      <EmergencyCard />

      <Button block variant="outline" onClick={() => setReportOpen(true)}>
        <ShieldAlert size={20} />
        Report an incident
      </Button>

      <SectionTitle>My reports</SectionTitle>
      <Async<Incident[]>
        query={incidents}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<ShieldCheck size={26} />} title="No incidents reported" hint="Spotted a hazard, near miss or injury? Report it so the team can act." />
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {[...d]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((i) => (
                <ListRow
                  key={i.id}
                  icon={<AlertTriangle size={18} />}
                  danger={i.severity === "High" || i.severity === "Critical"}
                  title={i.location}
                  subtitle={`${fmtDate(i.incidentDate)} · ${i.severity}`}
                  meta={<Badge tone={STATUS_TONE[i.status] ?? "gray"}>{STATUS_LABEL[i.status] ?? i.status}</Badge>}
                  onClick={() => setSelected(i)}
                  chevron={false}
                />
              ))}
          </ListCard>
        )}
      </Async>

      <SectionTitle
        action={
          <Button size="sm" variant="secondary" onClick={() => setRecordOpen(true)}>
            Add record
          </Button>
        }
      >
        My health records
      </SectionTitle>
      <Async<HealthRecord[]>
        query={records}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<HeartPulse size={26} />} title="No health records" hint="Log check-ups and vaccinations here — only you and HR can see them." />
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {[...d]
              .sort((a, b) => b.recordDate.localeCompare(a.recordDate))
              .map((r) => {
                const t = recordType(r.type);
                const Icon = t?.icon ?? HeartPulse;
                return (
                  <ListRow
                    key={r.id}
                    icon={<Icon size={18} />}
                    title={t?.label ?? r.type}
                    subtitle={`${fmtDate(r.recordDate)}${r.provider ? ` · ${r.provider}` : ""}${r.nextDueDate ? ` · next ${fmtDate(r.nextDueDate)}` : ""}`}
                    meta={dueTag(r.nextDueDate)}
                  />
                );
              })}
          </ListCard>
        )}
      </Async>

      <ReportSheet open={reportOpen} onClose={() => setReportOpen(false)} />
      <RecordSheet open={recordOpen} onClose={() => setRecordOpen(false)} />
      <IncidentSheet incident={selected} onClose={() => setSelected(null)} />
    </Screen>
  );
}
