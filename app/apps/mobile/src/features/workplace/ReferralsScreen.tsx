import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { ArrowRightLeft, Briefcase, CheckCircle2, UserPlus, Users } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDateShort } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Field, Input, ListCard, ListRow, Notice, Screen, SectionTitle, Segmented, Sheet, useToast } from "@/ui/kit";
import { Async, errMsg, getPath, SelectInput, useGet } from "./shared";

interface OpenJob { id: string; title: string; headcount: number }
interface Mine {
  id: string;
  fullName: string;
  createdAt: string;
  applications: { id: string; stage: string; requisition: { id: string; title: string } }[];
}
/** Internal openings come back as the full requisition (incl. pay range) — only the display fields are kept. */
interface Opening { id: string; code: string; title: string; headcount: number; department: string | null; targetJoinDate: string | null }
interface RawOpening { id: string; code: string; title: string; headcount: number; targetJoinDate: string | null; department: { name: string } | null }

type Tab = "jobs" | "refer" | "moves";

const STAGE_TONE: Record<string, "gray" | "blue" | "amber" | "green" | "red"> = {
  Applied: "gray",
  Screening: "blue",
  Interview: "blue",
  Offer: "amber",
  Offered: "amber",
  Hired: "green",
  Rejected: "red",
  Withdrawn: "gray",
};
const StageBadge = ({ stage }: { stage: string }) => <Badge tone={STAGE_TONE[stage] ?? "gray"}>{stage}</Badge>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ------------------------------ refer sheet ------------------------------ */

function ReferSheet({ open, onClose, jobs, jobId }: { open: boolean; onClose: () => void; jobs: OpenJob[]; jobId: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [req, setReq] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);

  const submit = useMutation({
    mutationFn: (b: { requisitionId: string; fullName: string; email: string }) => apiPost("/recruitment/referrals", b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "referrals"] });
      toast.success("Referral submitted — thank you!");
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setReq(jobId ?? jobs[0]?.id ?? "");
    setName("");
    setEmail("");
    setTouched(false);
    submit.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, jobId]);

  const nameBad = name.trim().length < 2;
  const emailBad = !EMAIL.test(email.trim());
  const go = () => {
    setTouched(true);
    if (!req || nameBad || emailBad) return;
    submit.mutate({ requisitionId: req, fullName: name.trim(), email: email.trim() });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Refer someone">
      {jobs.length === 0 ? (
        <EmptyState icon={<Briefcase size={26} />} title="No open roles" hint="There's nothing to refer into right now." />
      ) : (
        <>
          <Field label="Role">
            <SelectInput value={req} onChange={(e) => setReq(e.target.value)}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </SelectInput>
          </Field>
          <Field label="Their full name" error={touched && nameBad ? "Enter at least 2 characters" : undefined}>
            <Input value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" />
          </Field>
          <Field label="Their email" error={touched && emailBad ? "Enter a valid email address" : undefined} hint="HR will reach out to them. Only refer people who are happy to be contacted.">
            <Input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </Field>
          {submit.isError && <Notice tone="red">{errMsg(submit.error)}</Notice>}
          <Button block loading={submit.isPending} onClick={go}>
            Submit referral
          </Button>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------ tabs ------------------------------ */

function JobsTab({ jobs, onRefer }: { jobs: UseQueryResult<OpenJob[]>; onRefer: (id: string) => void }) {
  return (
    <Async<OpenJob[]>
      query={jobs}
      isEmpty={(d) => d.length === 0}
      empty={
        <Card>
          <EmptyState icon={<Briefcase size={26} />} title="No open roles right now" hint="When HR publishes a vacancy you can refer someone you know." />
        </Card>
      }
    >
      {(d) => (
        <>
          <Notice icon={<UserPlus size={16} />}>Know someone great? Pick a role and refer them.</Notice>
          <ListCard>
            {d.map((j) => (
              <div key={j.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">
                  <Briefcase size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{j.title}</p>
                  <p className="text-[13px] text-muted">{j.headcount} {j.headcount === 1 ? "opening" : "openings"}</p>
                </div>
                <Button size="sm" variant="secondary" className="min-h-11" onClick={() => onRefer(j.id)} aria-label={`Refer someone for ${j.title}`}>
                  Refer
                </Button>
              </div>
            ))}
          </ListCard>
        </>
      )}
    </Async>
  );
}

function ReferTab({ mine, onRefer }: { mine: UseQueryResult<Mine[]>; onRefer: () => void }) {
  return (
    <>
      <Button block onClick={onRefer}>
        <UserPlus size={20} />
        Refer someone
      </Button>
      <SectionTitle>My referrals</SectionTitle>
      <Async<Mine[]>
        query={mine}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<Users size={26} />} title="No referrals yet" hint="Referrals you submit are tracked here, from applied to hired." />
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {d.map((c) => {
              const app = c.applications[0];
              return (
                <ListRow
                  key={c.id}
                  icon={<Users size={18} />}
                  title={c.fullName}
                  subtitle={`${app?.requisition.title ?? "No role"} · ${fmtDateShort(c.createdAt)}`}
                  meta={app ? <StageBadge stage={app.stage} /> : null}
                />
              );
            })}
          </ListCard>
        )}
      </Async>
    </>
  );
}

function ApplySheet({ job, onClose }: { job: Opening | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const apply = useMutation({
    mutationFn: (id: string) => apiPost("/recruitment/internal-mobility", { requisitionId: id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "mobility"] });
      toast.success("Application sent to HR");
      onClose();
    },
  });
  useEffect(() => {
    if (job) apply.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);
  return (
    <Sheet open={!!job} onClose={onClose} title="Apply for this move">
      {job && (
        <>
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><ArrowRightLeft size={22} /></span>
            <div className="min-w-0">
              <p className="text-[16px] font-semibold">{job.title}</p>
              <p className="text-[13px] text-muted">{[job.department, job.code].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <Notice>HR will see your application and get in touch. Your manager isn't notified automatically.</Notice>
          {apply.isError && <Notice tone="red">{errMsg(apply.error)}</Notice>}
          <Button block loading={apply.isPending} onClick={() => apply.mutate(job.id)}>
            Send application
          </Button>
        </>
      )}
    </Sheet>
  );
}

function MovesTab({ openings, mine }: { openings: UseQueryResult<Opening[]>; mine: UseQueryResult<Mine[]> }) {
  const [job, setJob] = useState<Opening | null>(null);
  const applied = useMemo(() => new Set((mine.data ?? []).flatMap((c) => c.applications.map((a) => a.requisition.id))), [mine.data]);
  return (
    <>
      <SectionTitle>Internal openings</SectionTitle>
      <Async<Opening[]>
        query={openings}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<ArrowRightLeft size={26} />} title="No internal openings" hint="Roles open to current employees will appear here first." />
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {d.map((o) => (
              <div key={o.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><ArrowRightLeft size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{o.title}</p>
                  <p className="truncate text-[13px] text-muted">{[o.department, o.targetJoinDate ? `from ${fmtDateShort(o.targetJoinDate)}` : null].filter(Boolean).join(" · ") || o.code}</p>
                </div>
                {applied.has(o.id) ? (
                  <Badge tone="green"><CheckCircle2 size={13} className="mr-1" />Applied</Badge>
                ) : (
                  <Button size="sm" variant="secondary" className="min-h-11" onClick={() => setJob(o)} aria-label={`Apply for ${o.title}`}>
                    Apply
                  </Button>
                )}
              </div>
            ))}
          </ListCard>
        )}
      </Async>

      <SectionTitle>My applications</SectionTitle>
      <Async<Mine[]>
        query={mine}
        isEmpty={(d) => d.every((c) => c.applications.length === 0)}
        empty={
          <Card>
            <p className="text-center text-[13px] text-muted">You haven't applied for an internal move yet.</p>
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {d.flatMap((c) => c.applications).map((a) => (
              <ListRow key={a.id} icon={<Briefcase size={18} />} title={a.requisition.title} meta={<StageBadge stage={a.stage} />} />
            ))}
          </ListCard>
        )}
      </Async>
      <ApplySheet job={job} onClose={() => setJob(null)} />
    </>
  );
}

/* ------------------------------ screen ------------------------------ */

export function ReferralsScreen() {
  const [tab, setTab] = useState<Tab>("jobs");
  const [sheet, setSheet] = useState<{ open: boolean; jobId: string | null }>({ open: false, jobId: null });

  const jobs = useGet(["workplace", "referrals", "jobs"], getPath<OpenJob[]>("/recruitment/referrals/open-requisitions"));
  const referrals = useGet(["workplace", "referrals", "mine"], getPath<Mine[]>("/recruitment/referrals/mine"));
  const openings = useGet(["workplace", "mobility", "openings"], async () => {
    const raw = await apiGet<RawOpening[]>("/recruitment/internal-mobility/openings");
    return raw.map<Opening>((r) => ({ id: r.id, code: r.code, title: r.title, headcount: r.headcount, department: r.department?.name ?? null, targetJoinDate: r.targetJoinDate }));
  });
  const moves = useGet(["workplace", "mobility", "mine"], getPath<Mine[]>("/recruitment/internal-mobility/mine"));

  return (
    <Screen title="Referrals & jobs" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "jobs", label: "Open jobs" },
          { value: "refer", label: "Refer someone" },
          { value: "moves", label: "Internal moves" },
        ]}
      />
      {tab === "jobs" && <JobsTab jobs={jobs} onRefer={(id) => setSheet({ open: true, jobId: id })} />}
      {tab === "refer" && <ReferTab mine={referrals} onRefer={() => setSheet({ open: true, jobId: null })} />}
      {tab === "moves" && <MovesTab openings={openings} mine={moves} />}
      <ReferSheet open={sheet.open} onClose={() => setSheet((s) => ({ ...s, open: false }))} jobs={jobs.data ?? []} jobId={sheet.jobId} />
    </Screen>
  );
}
