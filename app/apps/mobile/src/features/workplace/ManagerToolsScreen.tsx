import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Briefcase, CheckCircle2, Lock, PiggyBank, UserCheck, Users } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, fmtMoney, todayIst } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, ListCard, ListRow, Notice, Screen, SectionTitle, Segmented, Sheet, Skeleton, Textarea, useToast } from "@/ui/kit";
import { Async, DateInput, errMsg, getPath, isStatus, SelectInput, useGet } from "./shared";

/* ------------------------------ types ------------------------------ */

interface Budget {
  departmentId: string;
  periodYear: number;
  allocatedAmount: number;
  spentTotal: number;
  remaining: number;
  utilizationPercent: number | null;
  breakdown: { expenseTotal: number; perDiemTotal: number; travelAdvanceTotal: number };
}
interface Report { id: string; legalName: string; employeeCode: string; department: string | null }
interface TeamDash { roster: Report[]; teamSize: number }
interface Opt { id: string; label: string }
interface MoveRequest {
  id: string;
  changeType: string;
  effectiveDate: string;
  reason: string;
  status: string; // Proposed | Approved | Applied | Rejected
  decisionNote: string | null;
  createdAt: string;
  employee: { id: string; legalName: string };
  toDepartment: { name: string } | null;
  toDesignation: { title: string } | null;
  toGrade: { name: string } | null;
}
interface PendingReq {
  id: string;
  code: string;
  title: string;
  headcount: number;
  compensationMin: number | null;
  compensationMax: number | null;
  targetJoinDate: string | null;
  department: { name: string } | null;
  hiringManager: { legalName: string } | null;
}

const CHANGE_TYPES = ["Transfer", "Promotion", "Demotion"] as const;
type ChangeType = (typeof CHANGE_TYPES)[number];
const MOVE_TONE: Record<string, "amber" | "green" | "red" | "gray"> = { Proposed: "amber", Approved: "green", Applied: "green", Rejected: "red" };
const MOVE_LABEL: Record<string, string> = { Proposed: "Awaiting HR", Approved: "Approved", Applied: "Applied", Rejected: "Rejected" };

const moveSummary = (m: MoveRequest) => [m.toDepartment?.name, m.toDesignation?.title, m.toGrade?.name].filter(Boolean).join(" · ") || "No destination";

/* ------------------------------ budget ------------------------------ */

function BudgetSection() {
  const { me } = useAuth();
  const q = useGet(["workplace", "mss", "budget"], getPath<Budget | null>("/mss/budget/mine"));
  if (isStatus(q.error, 403)) return null;
  return (
    <>
      <SectionTitle>Department budget</SectionTitle>
      {q.isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <Async<Budget | null> query={q} rows={1}>
          {(b) =>
            !b ? (
              <Card>
                <EmptyState icon={<PiggyBank size={26} />} title="No department linked" hint="Your profile isn't attached to a department, so there's no budget to show." />
              </Card>
            ) : (
              <Card>
                <div className="flex items-baseline justify-between">
                  <p className="text-[13px] text-muted">{me?.employee.department ?? "Your department"} · {b.periodYear}</p>
                  {b.utilizationPercent !== null && <Badge tone={b.utilizationPercent > 100 ? "red" : b.utilizationPercent >= 80 ? "amber" : "green"}>{b.utilizationPercent}% used</Badge>}
                </div>
                <p className={`mt-1 text-[28px] font-bold tabular-nums leading-tight ${b.remaining < 0 ? "text-red-600" : ""}`}>{fmtMoney(b.remaining)}</p>
                <p className="text-[12px] text-muted">{b.allocatedAmount > 0 ? "remaining" : "over budget — no allocation set for this year"}</p>
                {b.allocatedAmount > 0 && b.utilizationPercent !== null && (
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuenow={Math.min(100, b.utilizationPercent)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
                    <div className={`h-full rounded-full ${b.utilizationPercent > 100 ? "bg-red-500" : b.utilizationPercent >= 80 ? "bg-[#e0a526]" : "bg-brand-600"}`} style={{ width: `${Math.min(100, b.utilizationPercent)}%` }} />
                  </div>
                )}
                <dl className="mt-4 divide-y divide-line/70 text-[14px]">
                  {[
                    ["Allocated", b.allocatedAmount],
                    ["Spent", b.spentTotal],
                    ["Expenses", b.breakdown.expenseTotal],
                    ["Per-diem", b.breakdown.perDiemTotal],
                    ["Travel advances", b.breakdown.travelAdvanceTotal],
                  ].map(([k, v]) => (
                    <div key={k as string} className="flex justify-between py-2">
                      <dt className={k === "Expenses" || k === "Per-diem" || k === "Travel advances" ? "pl-3 text-muted" : "font-medium"}>{k as string}</dt>
                      <dd className="tabular-nums">{fmtMoney(v as number)}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )
          }
        </Async>
      )}
    </>
  );
}

/* ------------------------------ transfers / promotions ------------------------------ */

function MoveSheet({ open, onClose, reports }: { open: boolean; onClose: () => void; reports: Report[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [emp, setEmp] = useState("");
  const [type, setType] = useState<ChangeType>("Transfer");
  const [dept, setDept] = useState("");
  const [desig, setDesig] = useState("");
  const [grade, setGrade] = useState("");
  const [date, setDate] = useState(todayIst());
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  // Option lists load only when the sheet opens. Only id + name are kept (grades also carry pay bands server-side).
  const opts = (key: string, path: string, label: (r: Record<string, string>) => string) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useGet<Opt[]>(["workplace", "mss", key], async () => (await apiGet<Record<string, string>[]>(path)).map((r) => ({ id: r.id!, label: label(r) })), { enabled: open, staleTime: 5 * 60_000 });
  const depts = opts("departments", "/org/departments", (r) => r.name!);
  const desigs = opts("designations", "/org/designations", (r) => r.title!);
  const grades = opts("grades", "/org/grades", (r) => r.name!);

  const create = useMutation({
    mutationFn: (b: Record<string, string>) => apiPost("/mss/transfer-promotion", b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "mss", "moves"] });
      toast.success("Request sent to HR");
      onClose();
    },
  });
  useEffect(() => {
    if (!open) return;
    setEmp(reports[0]?.id ?? "");
    setType("Transfer");
    setDept("");
    setDesig("");
    setGrade("");
    setDate(todayIst());
    setReason("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const noDest = !dept && !desig && !grade;
  const dateBad = !date || date < todayIst();
  const submit = () => {
    setTouched(true);
    if (!emp || noDest || dateBad || !reason.trim()) return;
    create.mutate({ employeeId: emp, changeType: type, effectiveDate: date, reason: reason.trim(), ...(dept ? { toDepartmentId: dept } : {}), ...(desig ? { toDesignationId: desig } : {}), ...(grade ? { toGradeId: grade } : {}) });
  };
  const select = (label: string, value: string, set: (v: string) => void, q: { data?: Opt[]; isLoading: boolean }) => {
    const list = q.data ?? [];
    if (!q.isLoading && list.length === 0) return null; // nothing to choose from (or not permitted) — hide the field
    return (
      <Field label={label}>
        <SelectInput value={value} onChange={(e) => set(e.target.value)} disabled={q.isLoading}>
          <option value="">No change</option>
          {list.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </SelectInput>
      </Field>
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title="Transfer / promotion request">
      <Field label="Team member">
        <SelectInput value={emp} onChange={(e) => setEmp(e.target.value)}>
          {reports.map((r) => <option key={r.id} value={r.id}>{r.legalName} ({r.employeeCode})</option>)}
        </SelectInput>
      </Field>
      <div className="space-y-1.5">
        <span className="text-[13px] font-medium text-ink/80">Type of change</span>
        <Segmented<ChangeType> value={type} onChange={setType} options={CHANGE_TYPES.map((t) => ({ value: t, label: t }))} />
      </div>
      {select("Move to department", dept, setDept, depts)}
      {select("New designation", desig, setDesig, desigs)}
      {select("New grade", grade, setGrade, grades)}
      {touched && noDest && <p className="-mt-2 text-xs text-red-600">Choose at least one thing that changes.</p>}
      <Field label="Effective from" error={touched && dateBad ? "Pick today or a future date" : undefined}>
        <DateInput value={date} min={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Reason" error={touched && !reason.trim() ? "Give HR a reason" : undefined} hint={`${reason.length}/500`}>
        <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Why this change, and why now" />
      </Field>
      {create.isError && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>Send to HR</Button>
    </Sheet>
  );
}

function MovesSection() {
  const team = useGet(["workplace", "mss", "team"], async () => {
    const d = await apiGet<TeamDash>("/mss/team-dashboard");
    return d.roster.map<Report>((r) => ({ id: r.id, legalName: r.legalName, employeeCode: r.employeeCode, department: r.department }));
  });
  const mine = useGet(["workplace", "mss", "moves"], getPath<MoveRequest[]>("/mss/transfer-promotion/mine"));
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<MoveRequest | null>(null);
  const reports = useMemo(() => team.data ?? [], [team.data]);

  if (isStatus(team.error, 403) && isStatus(mine.error, 403)) return null;
  return (
    <>
      <SectionTitle>Transfers &amp; promotions</SectionTitle>
      <Card>
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><ArrowRightLeft size={22} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Propose a move for a direct report</p>
            <p className="text-[13px] text-muted">HR reviews every request before anything changes.</p>
          </div>
        </div>
        <Button block className="mt-4" disabled={team.isLoading || reports.length === 0} onClick={() => setOpen(true)}>
          New request
        </Button>
        {team.isSuccess && reports.length === 0 && <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted"><Users size={14} /> You have no direct reports to propose a move for.</p>}
        {team.isError && !isStatus(team.error, 403) && <p className="mt-2 text-[12px] text-red-700">Couldn't load your team: {errMsg(team.error)}</p>}
      </Card>

      <Async<MoveRequest[]>
        query={mine}
        rows={2}
        isEmpty={(d) => d.length === 0}
        empty={<Card><p className="text-center text-[13px] text-muted">You haven't raised any requests yet.</p></Card>}
      >
        {(d) => (
          <ListCard>
            {[...d].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((m) => (
              <ListRow
                key={m.id}
                icon={<ArrowRightLeft size={18} />}
                title={`${m.changeType} · ${m.employee.legalName}`}
                subtitle={`${moveSummary(m)} · from ${fmtDate(m.effectiveDate, { day: "numeric", month: "short" })}`}
                meta={<Badge tone={MOVE_TONE[m.status] ?? "gray"}>{MOVE_LABEL[m.status] ?? m.status}</Badge>}
                onClick={() => setSel(m)}
                chevron={false}
              />
            ))}
          </ListCard>
        )}
      </Async>

      <MoveSheet open={open} onClose={() => setOpen(false)} reports={reports} />
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? `${sel.changeType} request` : "Request"}>
        {sel && (
          <>
            <div className="flex items-center gap-3">
              <Avatar name={sel.employee.legalName} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold">{sel.employee.legalName}</p>
                <p className="text-[13px] text-muted">{moveSummary(sel)}</p>
              </div>
              <Badge tone={MOVE_TONE[sel.status] ?? "gray"}>{MOVE_LABEL[sel.status] ?? sel.status}</Badge>
            </div>
            <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px] text-[14px]">
              <div className="flex justify-between gap-4 px-4 py-3"><span className="text-muted">Effective</span><span className="font-medium">{fmtDate(sel.effectiveDate)}</span></div>
              <div className="px-4 py-3"><p className="text-muted">Your reason</p><p className="mt-1 whitespace-pre-wrap">{sel.reason}</p></div>
              {sel.decisionNote && <div className="px-4 py-3"><p className="text-muted">HR's note</p><p className="mt-1 whitespace-pre-wrap">{sel.decisionNote}</p></div>}
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

/* ------------------------------ hiring approvals ------------------------------ */

function HiringSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useGet(["workplace", "hiring", "pending"], getPath<PendingReq[]>("/recruitment/requisitions/pending-for-me"));
  const [sel, setSel] = useState<PendingReq | null>(null);
  const approve = useMutation({
    mutationFn: (id: string) => apiPost(`/recruitment/requisitions/${id}/approve`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "hiring"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success("Hiring request approved");
      setSel(null);
    },
  });
  useEffect(() => {
    if (sel) approve.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id]);

  return (
    <>
      <SectionTitle>Hiring approvals</SectionTitle>
      <Async<PendingReq[]>
        query={q}
        rows={2}
        forbidden="No hiring approvals for your role."
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<CheckCircle2 size={26} />} title="Nothing waiting on you" hint="Hiring requests that need your approval will show up here." />
          </Card>
        }
      >
        {(d) => (
          <ListCard>
            {d.map((r) => (
              <div key={r.id} className="flex min-h-[68px] items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><Briefcase size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{r.title}</p>
                  <p className="truncate text-[13px] text-muted">{[r.code, r.department?.name, `${r.headcount} ${r.headcount === 1 ? "opening" : "openings"}`].filter(Boolean).join(" · ")}</p>
                </div>
                <Button size="sm" variant="secondary" className="min-h-11" onClick={() => setSel(r)} aria-label={`Review ${r.title}`}>Review</Button>
              </div>
            ))}
          </ListCard>
        )}
      </Async>

      <Sheet open={!!sel} onClose={() => setSel(null)} title="Hiring request">
        {sel && (
          <>
            <div>
              <p className="text-[18px] font-bold leading-tight">{sel.title}</p>
              <p className="text-[13px] text-muted">{sel.code}</p>
            </div>
            <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px] text-[14px]">
              <Line label="Openings" value={String(sel.headcount)} />
              <Line label="Department" value={sel.department?.name} />
              <Line label="Hiring manager" value={sel.hiringManager?.legalName} />
              <Line label="Target start" value={sel.targetJoinDate ? fmtDate(sel.targetJoinDate) : null} />
              {(sel.compensationMin !== null || sel.compensationMax !== null) && <Line label="Pay range" value={`${fmtMoney(sel.compensationMin)} – ${fmtMoney(sel.compensationMax)}`} />}
            </div>
            <Notice icon={<UserCheck size={16} />}>Approving lets HR publish this role and start hiring.</Notice>
            {approve.isError && <Notice tone="red">{errMsg(approve.error)}</Notice>}
            <Button block loading={approve.isPending} onClick={() => approve.mutate(sel.id)}>Approve hiring</Button>
          </>
        )}
      </Sheet>
    </>
  );
}

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

/* ------------------------------ screen ------------------------------ */

export function ManagerToolsScreen() {
  const { me } = useAuth();
  if (me && !me.capabilities.isManager && !me.capabilities.isHr) {
    return (
      <Screen title="Manager tools" back>
        <EmptyState icon={<Lock size={26} />} title="For people managers" hint="These tools are available to managers and HR." />
      </Screen>
    );
  }
  return (
    <Screen title="Manager tools" back>
      <BudgetSection />
      <MovesSection />
      <HiringSection />
    </Screen>
  );
}
