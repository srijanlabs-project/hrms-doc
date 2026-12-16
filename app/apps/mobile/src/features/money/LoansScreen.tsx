import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HandCoins, Plus } from "lucide-react";
import { apiGet, apiPost, ApiError } from "@/lib/api/client";
import { fmtDate, fmtMoney } from "@/lib/format";
import { Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, Segmented, Sheet, Textarea, useToast } from "@/ui/kit";
import { DetailRow, errText, LoadError, numStr, Progress, Status } from "./shared";

interface Loan {
  id: string;
  type: "Loan" | "Advance";
  principal: number;
  monthlyInstallment: number;
  outstandingBalance: number;
  reason: string | null;
  interestRatePercent: number | null;
  totalInterestAccrued: number;
  status: "Requested" | "Approved" | "Rejected" | "Active" | "Closed" | string;
  decisionNote: string | null;
  decidedAt: string | null;
  closedAt: string | null;
  createdAt: string;
}

const MAX_SCHEDULE = 240;

interface Installment { n: number; month: string; emi: number; interest: number; balance: number }

/**
 * Repayment estimate. The API stores only principal, EMI, outstanding balance and (once approved) the annual
 * interest rate — there is no server-side schedule — so this is a projection: interest accrues monthly on the
 * outstanding balance before each installment, the same rule payroll applies. Starts next calendar month.
 */
function projectSchedule(start: number, emi: number, ratePct: number | null): { rows: Installment[]; stalls: boolean } {
  const rows: Installment[] = [];
  const monthly = (ratePct ?? 0) / 12 / 100;
  const now = new Date(Date.now() + 330 * 60_000);
  let balance = start;
  let stalls = false;
  for (let i = 1; balance > 0.5 && i <= MAX_SCHEDULE; i++) {
    const interest = Math.round(balance * monthly * 100) / 100;
    if (monthly > 0 && interest >= emi) {
      stalls = true;
      break;
    }
    const pay = Math.min(emi, balance + interest);
    balance = Math.round((balance + interest - pay) * 100) / 100;
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    rows.push({ n: i, month: d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }), emi: pay, interest, balance });
  }
  return { rows, stalls };
}

export function LoansScreen() {
  const [applying, setApplying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["loans", "mine"], queryFn: () => apiGet<Loan[]>("/payroll/loans/mine"), refetchOnMount: "always" });

  const list = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [q.data]);
  const active = list.filter((l) => l.status === "Active");
  const owed = active.reduce((s, l) => s + l.outstandingBalance, 0);
  const emiTotal = active.reduce((s, l) => s + Math.min(l.monthlyInstallment, l.outstandingBalance), 0);
  const selected = list.find((l) => l.id === selectedId) ?? null;

  return (
    <Screen
      title="Loans & advances"
      back
      right={
        <button aria-label="Apply for a loan or advance" onClick={() => setApplying(true)} className="mr-1 grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-brand-800 active:bg-brand-200">
          <Plus size={22} />
        </button>
      }
    >
      {q.isLoading ? (
        <LoadingList rows={3} />
      ) : q.isError ? (
        <LoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<HandCoins size={26} />} title="No loans or advances" hint="Need money before payday or a larger amount? Apply here — repayment comes out of your salary in monthly installments." action={<Button onClick={() => setApplying(true)}><Plus size={18} /> Apply now</Button>} />
      ) : (
        <>
          {active.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="glass rounded-2xl p-3.5">
                <p className="text-[12px] font-medium text-muted">Outstanding</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums text-brand-800">{fmtMoney(owed)}</p>
              </div>
              <div className="glass rounded-2xl p-3.5">
                <p className="text-[12px] font-medium text-muted">Next EMI</p>
                <p className="mt-0.5 text-[20px] font-bold tabular-nums">{fmtMoney(emiTotal)}</p>
              </div>
            </div>
          )}
          <ListCard>
            {list.map((l) => (
              <ListRow
                key={l.id}
                icon={<HandCoins size={18} />}
                title={`${l.type} · ${fmtMoney(l.principal)}`}
                subtitle={l.status === "Active" ? `${fmtMoney(l.outstandingBalance)} left · EMI ${fmtMoney(l.monthlyInstallment)}` : `EMI ${fmtMoney(l.monthlyInstallment)} · applied ${fmtDate(l.createdAt, { day: "numeric", month: "short" })}`}
                meta={<Status status={l.status} />}
                onClick={() => setSelectedId(l.id)}
              />
            ))}
          </ListCard>
        </>
      )}

      <ApplySheet open={applying} onClose={() => setApplying(false)} />
      <LoanSheet loan={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

/* ------------------------------ apply ------------------------------ */

function ApplySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Apply for a loan">
      <ApplyForm onClose={onClose} />
    </Sheet>
  );
}

function ApplyForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState<"Loan" | "Advance">("Loan");
  const [principal, setPrincipal] = useState("");
  const [emi, setEmi] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ principal?: string; emi?: string; reason?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<Loan | null>(null);

  const p = Number(principal);
  const m = Number(emi);
  const months = p > 0 && m > 0 && m <= p ? Math.ceil(p / m) : null;

  const create = useMutation({
    mutationFn: () => apiPost<Loan>("/payroll/loans", { type, principal: p, monthlyInstallment: m, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
    onSuccess: (loan) => {
      void qc.invalidateQueries({ queryKey: ["loans"] });
      toast.success("Application sent to HR");
      setDone(loan);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload.fieldErrors?.length) {
        const next: typeof errors = {};
        for (const fe of e.payload.fieldErrors) {
          if (fe.field === "principal") next.principal ??= fe.message;
          if (fe.field === "monthlyInstallment") next.emi ??= fe.message;
          if (fe.field === "reason") next.reason ??= fe.message;
        }
        setErrors(next);
      }
      setFormError(errText(e, "Couldn't send the application. Try again."));
    },
  });

  if (done) {
    return (
      <>
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 size={30} /></span>
          <p className="text-[17px] font-semibold">Application sent</p>
          <p className="text-[15px] font-medium tabular-nums">{done.type} · {fmtMoney(done.principal)}</p>
          <p className="max-w-64 text-[13px] text-muted">HR will review it. Once approved, the monthly installment is deducted from your salary.</p>
        </div>
        <Button block onClick={onClose}>Done</Button>
      </>
    );
  }

  const submit = () => {
    setFormError(null);
    const er: typeof errors = {};
    if (!(p > 0)) er.principal = "Enter the amount you need.";
    if (!(m > 0)) er.emi = "Enter a monthly installment you can afford.";
    else if (p > 0 && m > p) er.emi = "The installment can't be more than the amount borrowed.";
    if (reason.length > 500) er.reason = "Keep this under 500 characters.";
    setErrors(er);
    if (Object.keys(er).length) return setFormError("Please fix the highlighted fields.");
    create.mutate();
  };

  return (
    <>
      {formError && <Notice tone="red">{formError}</Notice>}
      <Segmented<"Loan" | "Advance"> value={type} onChange={setType} options={[{ value: "Loan", label: "Loan" }, { value: "Advance", label: "Salary advance" }]} />
      <Field label="Amount needed (₹)" error={errors.principal}>
        <Input inputMode="decimal" value={principal} onChange={(e) => { setPrincipal(numStr(e.target.value)); setErrors((x) => ({ ...x, principal: undefined })); }} placeholder="0" />
      </Field>
      <Field label="Monthly installment (₹)" error={errors.emi} hint={months ? `Repaid in about ${months} ${months === 1 ? "month" : "months"} (before any interest).` : "How much can be deducted from your salary each month."}>
        <Input inputMode="decimal" value={emi} onChange={(e) => { setEmi(numStr(e.target.value)); setErrors((x) => ({ ...x, emi: undefined })); }} placeholder="0" />
      </Field>
      <Field label="Reason (optional)" error={errors.reason} hint={`${reason.length}/500`}>
        <Textarea maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What do you need it for?" />
      </Field>
      <Notice>HR decides whether to approve and whether interest applies. If it does, you'll see the rate on the loan once approved.</Notice>
      <Button block loading={create.isPending} onClick={submit}>Submit application</Button>
    </>
  );
}

/* ------------------------------ detail ------------------------------ */

function LoanSheet({ loan, onClose }: { loan: Loan | null; onClose: () => void }) {
  if (!loan) return null;
  const isActive = loan.status === "Active";
  const isOpenRequest = loan.status === "Requested";
  const repaid = Math.max(0, loan.principal - loan.outstandingBalance);
  const start = isActive ? loan.outstandingBalance : loan.principal;
  const { rows, stalls } = projectSchedule(start, loan.monthlyInstallment, loan.interestRatePercent);
  const showSchedule = isActive || isOpenRequest;
  const shown = rows.slice(0, 12);

  return (
    <Sheet open onClose={onClose} title={`${loan.type} · ${fmtMoney(loan.principal)}`}>
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] text-muted">{isActive ? "Outstanding" : "Amount"}</p>
            <p className="text-[26px] font-bold tabular-nums">{fmtMoney(isActive ? loan.outstandingBalance : loan.principal)}</p>
          </div>
          <Status status={loan.status} />
        </div>
        {isActive && (
          <div className="mt-3 space-y-1.5">
            <Progress value={repaid} max={loan.principal} label="Repaid so far" />
            <p className="text-[12px] text-muted">{fmtMoney(repaid)} of {fmtMoney(loan.principal)} repaid</p>
          </div>
        )}
      </Card>
      {isOpenRequest && <Notice>Waiting for HR to review. Nothing is deducted until it's approved.</Notice>}
      {loan.status === "Rejected" && <Notice tone="red"><span className="font-semibold">Reason: </span>{loan.decisionNote || "No reason was given."}</Notice>}
      {loan.status === "Closed" && <Notice tone="green">Fully repaid{loan.closedAt ? ` on ${fmtDate(loan.closedAt)}` : ""}.</Notice>}

      <div className="divide-y divide-line/70">
        <DetailRow label="Type">{loan.type === "Advance" ? "Salary advance" : "Loan"}</DetailRow>
        <DetailRow label="Amount">{fmtMoney(loan.principal)}</DetailRow>
        <DetailRow label="Monthly installment">{fmtMoney(loan.monthlyInstallment)}</DetailRow>
        {loan.interestRatePercent != null && <DetailRow label="Interest rate">{loan.interestRatePercent}% a year</DetailRow>}
        {loan.totalInterestAccrued > 0 && <DetailRow label="Interest so far">{fmtMoney(loan.totalInterestAccrued)}</DetailRow>}
        {loan.reason && <DetailRow label="Reason">{loan.reason}</DetailRow>}
        <DetailRow label="Applied">{fmtDate(loan.createdAt)}</DetailRow>
        {loan.decidedAt && <DetailRow label="Decided">{fmtDate(loan.decidedAt)}</DetailRow>}
      </div>

      {showSchedule && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[15px] font-semibold">Estimated repayment</h3>
            {rows.length > 0 && <span className="text-[12px] text-muted">{rows.length} {rows.length === 1 ? "month" : "months"}</span>}
          </div>
          {stalls ? (
            <Notice tone="amber">At this interest rate the installment doesn't cover the monthly interest, so the balance won't reduce. Talk to HR about the installment.</Notice>
          ) : (
            <>
              <div className="glass divide-y divide-line/70 overflow-hidden rounded-2xl text-[13px]">
                <div className="grid grid-cols-[1fr_auto_auto] gap-3 px-3.5 py-2 text-[12px] font-medium text-muted">
                  <span>Month</span><span className="text-right">EMI</span><span className="w-20 text-right">Balance</span>
                </div>
                {shown.map((r) => (
                  <div key={r.n} className="grid grid-cols-[1fr_auto_auto] gap-3 px-3.5 py-2.5">
                    <span>{r.month}</span>
                    <span className="text-right font-medium tabular-nums">{fmtMoney(r.emi)}</span>
                    <span className="w-20 text-right tabular-nums text-muted">{fmtMoney(r.balance)}</span>
                  </div>
                ))}
                {rows.length > shown.length && <p className="px-3.5 py-2.5 text-center text-[12px] text-muted">…and {rows.length - shown.length} more installments</p>}
              </div>
              <p className="text-[12px] text-muted">An estimate from today's balance, starting next month{loan.interestRatePercent ? ", with monthly interest on the outstanding balance" : ""}. Your payslip shows what was actually deducted.</p>
            </>
          )}
        </section>
      )}
    </Sheet>
  );
}
