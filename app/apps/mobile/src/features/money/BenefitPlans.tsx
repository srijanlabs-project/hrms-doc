import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartPulse, PiggyBank, Sparkles, Wallet } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtMoney, todayIst } from "@/lib/format";
import { DateInput } from "@/features/leave/fields";
import { Button, Card, EmptyState, Field, Input, LoadingList, Notice, Sheet, Textarea, useToast } from "@/ui/kit";
import { errText, fmtDay, LoadError, numStr, Progress, Status } from "./shared";

export interface Plan {
  id: string;
  code: string;
  name: string;
  category: "Insurance" | "Retirement" | "Wellness" | "FlexAllowance" | string;
  employerCost: number;
  employeeCost: number;
  maxAnnualAllocation: number | null;
  isActive: boolean;
}

export interface Enrollment {
  id: string;
  benefitPlanId: string;
  status: "Enrolled" | "Waived" | "Terminated" | string;
  effectiveDate: string;
  allocatedAmount: number | null;
  waiverReason: string | null;
  benefitPlan: Plan;
}

interface Basket { annualAmount: number | null; allocated: number; remaining: number | null }

const CATEGORY: Record<string, { label: string; icon: JSX.Element }> = {
  Insurance: { label: "Insurance", icon: <HeartPulse size={20} /> },
  Retirement: { label: "Retirement", icon: <PiggyBank size={20} /> },
  Wellness: { label: "Wellness", icon: <Sparkles size={20} /> },
  FlexAllowance: { label: "Flexible allowance", icon: <Wallet size={20} /> },
};

const costLine = (p: Plan) =>
  p.category === "FlexAllowance"
    ? p.maxAnnualAllocation != null ? `Choose up to ${fmtMoney(p.maxAnnualAllocation)} a year` : "Choose your own yearly amount"
    : [p.employeeCost > 0 ? `${fmtMoney(p.employeeCost)}/month from your pay` : "No cost to you", p.employerCost > 0 ? `company adds ${fmtMoney(p.employerCost)}/month` : ""].filter(Boolean).join(" · ");

export function PlansTab() {
  const plans = useQuery({ queryKey: ["benefits", "plans"], queryFn: () => apiGet<Plan[]>("/benefits/plans") });
  const mine = useQuery({ queryKey: ["benefits", "enrollments"], queryFn: () => apiGet<Enrollment[]>("/benefits/enrollments/my"), refetchOnMount: "always" });
  const basket = useQuery({ queryKey: ["benefits", "basket"], queryFn: () => apiGet<Basket>("/benefits/flex-basket"), refetchOnMount: "always" });

  const [enrolling, setEnrolling] = useState<Plan | null>(null);
  const [waiving, setWaiving] = useState<Enrollment | null>(null);

  const byPlan = useMemo(() => new Map((mine.data ?? []).map((e) => [e.benefitPlanId, e])), [mine.data]);
  const activePlans = useMemo(() => (plans.data ?? []).filter((p) => p.isActive), [plans.data]);
  const orphan = useMemo(() => (mine.data ?? []).filter((e) => e.status === "Enrolled" && !activePlans.some((p) => p.id === e.benefitPlanId)), [mine.data, activePlans]);

  if (plans.isLoading || mine.isLoading) return <LoadingList rows={4} />;
  const err = plans.error ?? mine.error;
  if (err) return <LoadError error={err} onRetry={() => { void plans.refetch(); void mine.refetch(); void basket.refetch(); }} />;

  const b = basket.data;
  return (
    <>
      {b && b.annualAmount != null && (
        <Card className="space-y-2.5">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[12px] text-muted">Flex basket · yearly</p>
              <p className="text-[22px] font-bold tabular-nums text-brand-800">{fmtMoney(b.remaining ?? 0)} <span className="text-[13px] font-medium text-muted">left</span></p>
            </div>
            <p className="text-right text-[13px] text-muted">{fmtMoney(b.allocated)} of {fmtMoney(b.annualAmount)} used</p>
          </div>
          <Progress value={b.allocated} max={b.annualAmount} label="Flex basket used" />
        </Card>
      )}

      {activePlans.length === 0 && orphan.length === 0 ? (
        <EmptyState icon={<HeartPulse size={26} />} title="No plans available" hint="Your company hasn't published any benefit plans yet. Check back later." />
      ) : (
        <ul className="space-y-3">
          {activePlans.map((p) => {
            const e = byPlan.get(p.id);
            const enrolled = e?.status === "Enrolled";
            const cat = CATEGORY[p.category] ?? CATEGORY.Insurance!;
            return (
              <li key={p.id} className="glass rounded-[22px] p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{cat.icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug">{p.name}</p>
                    <p className="text-[12px] text-muted">{cat.label}</p>
                    <p className="mt-1 text-[13px] text-ink/80">{costLine(p)}</p>
                  </div>
                  {e && <Status status={e.status} />}
                </div>
                {enrolled && e && (
                  <p className="mt-2.5 text-[13px] text-muted">
                    Active since {fmtDay(e.effectiveDate)}
                    {e.allocatedAmount != null ? ` · ${fmtMoney(e.allocatedAmount)} a year (${fmtMoney(e.allocatedAmount / 12)}/month)` : ""}
                  </p>
                )}
                {e?.status === "Waived" && e.waiverReason && <p className="mt-2.5 text-[13px] text-muted">You opted out: {e.waiverReason}</p>}
                <div className="mt-3">
                  {enrolled && e ? (
                    <Button block size="sm" variant="secondary" onClick={() => setWaiving(e)}>Opt out</Button>
                  ) : (
                    <Button block size="sm" onClick={() => setEnrolling(p)}>{e ? "Enroll again" : "Enroll"}</Button>
                  )}
                </div>
              </li>
            );
          })}
          {orphan.map((e) => (
            <li key={e.id} className="glass rounded-[22px] p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{(CATEGORY[e.benefitPlan.category] ?? CATEGORY.Insurance!).icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-snug">{e.benefitPlan.name}</p>
                  <p className="text-[12px] text-muted">No longer offered · active since {fmtDay(e.effectiveDate)}</p>
                </div>
                <Status status={e.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="px-2 text-center text-[12px] text-muted">Costs come out of your monthly pay; flexible allowances are added to it. Changes apply from the date you pick.</p>

      <EnrollSheet plan={enrolling} basket={b ?? null} onClose={() => setEnrolling(null)} />
      <WaiveSheet enrollment={waiving} onClose={() => setWaiving(null)} />
    </>
  );
}

/* ------------------------------ enroll ------------------------------ */

function EnrollSheet({ plan, basket, onClose }: { plan: Plan | null; basket: Basket | null; onClose: () => void }) {
  if (!plan) return null;
  return (
    <Sheet open onClose={onClose} title={`Enroll · ${plan.name}`}>
      <EnrollForm plan={plan} basket={basket} onClose={onClose} />
    </Sheet>
  );
}

function EnrollForm({ plan, basket, onClose }: { plan: Plan; basket: Basket | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const flex = plan.category === "FlexAllowance";
  const [date, setDate] = useState(todayIst());
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | undefined>();

  // Room left for this plan: the plan's own cap, and what's left of the yearly basket (this plan isn't enrolled, so none of the basket is already its own).
  const limits = [plan.maxAnnualAllocation, basket?.remaining ?? null].filter((v): v is number => v != null);
  const maxAlloc = limits.length ? Math.max(0, Math.min(...limits)) : null;
  const n = Number(amount);

  const enroll = useMutation({
    mutationFn: () => apiPost("/benefits/enrollments", { benefitPlanId: plan.id, effectiveDate: date, ...(flex ? { allocatedAmount: n } : {}) }),
    onSuccess: () => {
      toast.success(`Enrolled in ${plan.name}`);
      void qc.invalidateQueries({ queryKey: ["benefits"] });
      onClose();
    },
    onError: (e) => setError(errText(e, "Couldn't enroll. Try again.")),
  });

  const submit = () => {
    setError(null);
    setAmountError(undefined);
    if (!date) return setError("Pick the date the plan should start.");
    if (flex) {
      if (!(n > 0)) return setAmountError("Enter how much you want to allocate for the year.");
      if (maxAlloc != null && n > maxAlloc) return setAmountError(`You can allocate up to ${fmtMoney(maxAlloc)}.`);
    }
    enroll.mutate();
  };

  return (
    <>
      {error && <Notice tone="red">{error}</Notice>}
      <Card className="bg-brand-50/60">
        <p className="text-[13px] text-ink/80">{costLine(plan)}</p>
      </Card>
      <Field label="Starts on">
        <DateInput min={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {flex && (
        <Field label="Yearly allocation (₹)" error={amountError} hint={[maxAlloc != null ? `Up to ${fmtMoney(maxAlloc)}` : null, n > 0 ? `≈ ${fmtMoney(n / 12)} added to your pay each month` : null].filter(Boolean).join(" · ") || undefined}>
          <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(numStr(e.target.value)); setAmountError(undefined); }} placeholder="0" />
        </Field>
      )}
      {!flex && plan.employeeCost > 0 && <Notice>{fmtMoney(plan.employeeCost)} will be deducted from your pay every month from the start date.</Notice>}
      <Button block loading={enroll.isPending} onClick={submit}>Confirm enrollment</Button>
    </>
  );
}

/* ------------------------------ waive ------------------------------ */

function WaiveSheet({ enrollment, onClose }: { enrollment: Enrollment | null; onClose: () => void }) {
  if (!enrollment) return null;
  return (
    <Sheet open onClose={onClose} title={`Opt out · ${enrollment.benefitPlan.name}`}>
      <WaiveForm enrollment={enrollment} onClose={onClose} />
    </Sheet>
  );
}

function WaiveForm({ enrollment, onClose }: { enrollment: Enrollment; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const waive = useMutation({
    mutationFn: () => apiPost(`/benefits/enrollments/${enrollment.id}/waive`, { reason: reason.trim() }),
    onSuccess: () => {
      toast.success("You've opted out of this plan");
      void qc.invalidateQueries({ queryKey: ["benefits"] });
      onClose();
    },
    onError: (e) => setError(errText(e, "Couldn't opt out. Try again.")),
  });
  const submit = () => {
    if (reason.trim().length < 2) return setError("Tell us briefly why you're opting out.");
    setError(null);
    waive.mutate();
  };
  return (
    <>
      <Notice tone="amber">Opting out stops the pay deduction or allowance for this plan. You may only be able to rejoin during an enrollment window.</Notice>
      <Field label="Reason" error={error ?? undefined} hint={`${reason.length}/500`}>
        <Textarea maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} placeholder="e.g. Covered under my spouse's policy" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onClose}>Keep plan</Button>
        <Button variant="danger" loading={waive.isPending} onClick={submit}>Opt out</Button>
      </div>
    </>
  );
}
