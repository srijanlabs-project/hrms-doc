import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Eye, EyeOff, FileText, Wallet } from "lucide-react";
import { apiBlob, apiGet } from "@/lib/api/client";
import { fmtMoney } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, ListCard, Notice, Screen, Skeleton, useToast } from "@/ui/kit";
import { InfoRow } from "@/ui/extras";
import { deliverPdf, purgeCachedPayslips } from "./deliverPdf";

/** GET /payroll/payslips/my — approved/closed payroll results for the signed-in employee, newest first. */
interface Payslip {
  id: string;
  payableDays: number;
  totalWorkingDays: number;
  basic: number | null;
  hra: number | null;
  specialAllowance: number | null;
  grossEarnings: number | null;
  pfEmployee: number | null;
  pfEmployer: number | null;
  esicEmployee: number | null;
  esicEmployer: number | null;
  professionalTax: number | null;
  tds: number | null;
  otherDeductions: number | null;
  arrearsIncluded: number | null;
  netPay: number | null;
  componentBreakdown: { code: string; amount: number }[] | null;
  adhocDeductions: { label: string; amount: number }[] | null;
  payrollRun: { periodYear: number; periodMonth: number; status: string };
}

interface Line { label: string; amount: number }

const stepLabel = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const prettyCode = (code: string) => (code.length <= 4 ? code.toUpperCase() : code.toLowerCase().replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
const num = (v: number | null | undefined) => v ?? 0;
const fmtDays = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function earningsOf(p: Payslip): Line[] {
  const base: Line[] = Array.isArray(p.componentBreakdown)
    ? p.componentBreakdown.map((c) => ({ label: prettyCode(c.code), amount: c.amount }))
    : [
        { label: "Basic", amount: num(p.basic) },
        { label: "HRA", amount: num(p.hra) },
        { label: "Special allowance", amount: num(p.specialAllowance) },
      ];
  if (num(p.arrearsIncluded) > 0) base.push({ label: "Arrears", amount: num(p.arrearsIncluded) });
  return base.filter((l) => l.amount !== 0);
}

function deductionsOf(p: Payslip): Line[] {
  const rows: Line[] = [
    { label: "Provident fund", amount: num(p.pfEmployee) },
    { label: "ESIC", amount: num(p.esicEmployee) },
    { label: "Professional tax", amount: num(p.professionalTax) },
    { label: "Income tax (TDS)", amount: num(p.tds) },
    { label: "Other deductions", amount: num(p.otherDeductions) },
    ...(Array.isArray(p.adhocDeductions) ? p.adhocDeductions.map((d) => ({ label: d.label, amount: d.amount })) : []),
  ];
  return rows.filter((l) => l.amount !== 0);
}

const MASK = "••••••";

export function PayslipsScreen() {
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const toast = useToast();

  const q = useQuery({
    queryKey: ["payslips"],
    queryFn: () => apiGet<Payslip[]>("/payroll/payslips/my"),
    refetchOnMount: "always",
  });

  useEffect(() => {
    void purgeCachedPayslips();
  }, []);

  /** Newest first: index 0 is the latest month, higher indexes are older. */
  const rows = useMemo(
    () => [...(q.data ?? [])].sort((a, b) => b.payrollRun.periodYear - a.payrollRun.periodYear || b.payrollRun.periodMonth - a.payrollRun.periodMonth),
    [q.data],
  );
  const current = rows[Math.min(index, Math.max(0, rows.length - 1))];
  const year = current?.payrollRun.periodYear ?? 0;
  const month = current?.payrollRun.periodMonth ?? 0;

  const download = useMutation({
    mutationFn: async () => {
      const blob = await apiBlob(`/payroll/payslips/my/${year}/${month}/pdf`);
      return deliverPdf(blob, `payslip-${year}-${String(month).padStart(2, "0")}.pdf`);
    },
    // Deliberately generic: payslip contents/amounts never go into toasts or logs.
    onSuccess: (shared) => shared && toast.success("Payslip ready"),
    onError: (e) => toast.error(e instanceof Error && e.message ? e.message : "Couldn't download the payslip. Try again."),
  });

  const money = (v: number | null | undefined) => (hidden ? MASK : fmtMoney(v));

  return (
    <Screen
      title="Payslip"
      back
      right={
        rows.length > 0 ? (
          <button aria-label={hidden ? "Show amounts" : "Hide amounts"} onClick={() => setHidden((h) => !h)} className="mr-1 grid h-11 w-11 place-items-center rounded-full text-ink/70 active:bg-brand-100/70">
            {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        ) : undefined
      }
    >
      {q.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="mx-auto h-12 w-52 !rounded-full" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
      ) : !current ? (
        <EmptyState icon={<Wallet size={26} />} title="No payslips yet" hint="Your payslip appears here once payroll for a month is approved." />
      ) : (
        <PayslipView
          payslip={current}
          label={stepLabel(year, month)}
          hidden={hidden}
          expanded={expanded}
          onToggleExpanded={() => setExpanded((e) => !e)}
          canOlder={index < rows.length - 1}
          canNewer={index > 0}
          onOlder={() => setIndex(index + 1)}
          onNewer={() => setIndex(index - 1)}
          downloading={download.isPending}
          onDownload={() => download.mutate()}
          money={money}
        />
      )}
    </Screen>
  );
}

function PayslipView({
  payslip,
  label,
  hidden,
  expanded,
  onToggleExpanded,
  canOlder,
  canNewer,
  onOlder,
  onNewer,
  downloading,
  onDownload,
  money,
}: {
  payslip: Payslip;
  label: string;
  hidden: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  canOlder: boolean;
  canNewer: boolean;
  onOlder: () => void;
  onNewer: () => void;
  downloading: boolean;
  onDownload: () => void;
  money: (v: number | null | undefined) => string;
}) {
  const earnings = earningsOf(payslip);
  const deductions = deductionsOf(payslip);
  const gross = payslip.grossEarnings ?? earnings.reduce((s, l) => s + l.amount, 0);
  const totalDeductions = deductions.reduce((s, l) => s + l.amount, 0);
  const employer = num(payslip.pfEmployer) + num(payslip.esicEmployer);

  return (
    <>
      <div className="glass mx-auto flex w-fit items-center rounded-full p-1">
        <button aria-label="Older payslip" disabled={!canOlder} onClick={onOlder} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70 disabled:opacity-30">
          <ChevronLeft size={22} />
        </button>
        <span className="min-w-32 text-center text-[15px] font-semibold" aria-live="polite">{label}</span>
        <button aria-label="Newer payslip" disabled={!canNewer} onClick={onNewer} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70 disabled:opacity-30">
          <ChevronRight size={22} />
        </button>
      </div>

      <Card>
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700">
            <FileText size={28} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] text-muted">Net Pay</p>
            <p className="truncate text-[30px] font-bold leading-tight tracking-tight tabular-nums">{money(payslip.netPay)}</p>
          </div>
          <span className="ml-auto self-start"><Badge tone="green">{payslip.payrollRun.status}</Badge></span>
        </div>
        <p className="mt-2 text-[12px] text-muted">{fmtDays(payslip.payableDays)} of {fmtDays(payslip.totalWorkingDays)} working days paid</p>
      </Card>

      <ListCard>
        <InfoRow label="Gross Salary" value={money(gross)} />
        <InfoRow label="Deductions" value={money(totalDeductions)} />
        <InfoRow label="Net Pay" value={money(payslip.netPay)} strong />
      </ListCard>

      <Button block loading={downloading} onClick={onDownload}>
        <Download size={18} /> Download Payslip
      </Button>

      <Button block variant="ghost" onClick={onToggleExpanded} aria-expanded={expanded}>
        {expanded ? "Hide breakdown" : "View full breakdown"} <ChevronDown size={16} className={expanded ? "rotate-180" : ""} />
      </Button>

      {expanded && (
        <>
          <BreakdownCard title="Earnings" lines={earnings} hidden={hidden} />
          <BreakdownCard title="Deductions" lines={deductions} hidden={hidden} />
          {employer > 0 && <Notice>Your employer also contributed {money(employer)} towards PF/ESIC. This is not part of your take-home.</Notice>}
        </>
      )}
    </>
  );
}

function BreakdownCard({ title, lines, hidden }: { title: string; lines: Line[]; hidden: boolean }) {
  return (
    <section className="space-y-1.5">
      <h3 className="px-1 text-[15px] font-semibold">{title}</h3>
      <ListCard>
        {lines.length === 0 ? <p className="px-4 py-3 text-[13px] text-muted">None this month.</p> : lines.map((l, i) => <InfoRow key={`${l.label}-${i}`} label={l.label} value={<span className="tabular-nums">{hidden ? MASK : fmtMoney(l.amount)}</span>} />)}
      </ListCard>
    </section>
  );
}
