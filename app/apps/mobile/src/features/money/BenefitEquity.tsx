import { useQuery } from "@tanstack/react-query";
import { TrendingUp } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { fmtMoney } from "@/lib/format";
import { Donut } from "@/ui/extras";
import { Badge, Card, EmptyState, LoadingList, Notice } from "@/ui/kit";
import { DetailRow, fmtDay, LoadError } from "./shared";

interface Grant {
  id: string;
  totalUnits: number;
  grantDate: string;
  vestingStartDate: string;
  vestingYears: number;
  cliffMonths: number;
  exercisePrice: number | null;
  status: "Active" | "Cancelled" | string;
  /** Computed live by the API: monthly-linear vesting after the cliff. */
  vestedUnits: number;
}

const units = (n: number) => n.toLocaleString("en-IN");
const addMonths = (iso: string, m: number) => {
  const d = new Date(iso);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, d.getUTCDate())).toISOString();
};

export function EquityTab() {
  const q = useQuery({ queryKey: ["benefits", "esop"], queryFn: () => apiGet<Grant[]>("/compensation-planning/esop-grants/mine"), refetchOnMount: "always" });
  if (q.isLoading) return <LoadingList rows={2} />;
  if (q.isError) return <LoadError error={q.error} onRetry={() => void q.refetch()} />;
  const grants = [...(q.data ?? [])].sort((a, b) => b.grantDate.localeCompare(a.grantDate));
  if (grants.length === 0) return <EmptyState icon={<TrendingUp size={26} />} title="No equity grants" hint="If your company grants stock options, your grants and vesting schedule will appear here." />;

  return (
    <>
      {grants.map((g) => (
        <GrantCard key={g.id} g={g} />
      ))}
      <Notice>Exercising or selling options isn't done in the app. Contact HR or finance when you're ready to exercise vested units.</Notice>
    </>
  );
}

function GrantCard({ g }: { g: Grant }) {
  const cancelled = g.status === "Cancelled";
  const pct = g.totalUnits > 0 ? Math.round((g.vestedUnits / g.totalUnits) * 100) : 0;
  const cliff = addMonths(g.vestingStartDate, g.cliffMonths);
  const end = addMonths(g.vestingStartDate, g.vestingYears * 12);
  const beforeCliff = Date.now() < new Date(cliff).getTime();
  const done = g.vestedUnits >= g.totalUnits;
  const perMonth = Math.floor(g.totalUnits / (g.vestingYears * 12));

  return (
    <Card className={cancelled ? "opacity-70" : undefined}>
      <div className="flex items-center justify-between">
        <h3 className="text-[16px] font-semibold">{units(g.totalUnits)} units</h3>
        <Badge tone={cancelled ? "red" : done ? "green" : "blue"}>{cancelled ? "Cancelled" : done ? "Fully vested" : "Vesting"}</Badge>
      </div>

      <div className="mt-3 flex items-center gap-4">
        <Donut size={104} stroke={11} segments={[{ value: g.vestedUnits, color: "#6B8F3A" }, { value: Math.max(0, g.totalUnits - g.vestedUnits), color: "#DDE8C2" }]}>
          <div>
            <p className="text-[22px] font-bold leading-none tabular-nums">{pct}%</p>
            <p className="mt-0.5 text-[11px] text-muted">vested</p>
          </div>
        </Donut>
        <div className="min-w-0 flex-1 space-y-1.5 text-[13px]">
          <p className="flex items-center justify-between"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#6B8F3A]" />Vested</span><b className="tabular-nums">{units(g.vestedUnits)}</b></p>
          <p className="flex items-center justify-between"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#DDE8C2]" />Yet to vest</span><b className="tabular-nums">{units(Math.max(0, g.totalUnits - g.vestedUnits))}</b></p>
        </div>
      </div>

      {cancelled ? (
        <p className="mt-3 text-[13px] text-muted">This grant was cancelled, so vesting has stopped.</p>
      ) : (
        <p className="mt-3 rounded-xl bg-brand-50/80 px-3.5 py-2.5 text-[13px] text-ink/85">
          {done
            ? "All units have vested."
            : beforeCliff
              ? `Nothing vests until the cliff on ${fmtDay(cliff)}. After that, units vest monthly (about ${units(perMonth)} a month).`
              : `About ${units(perMonth)} units vest each month until ${fmtDay(end)}.`}
        </p>
      )}

      <div className="mt-2 divide-y divide-line/70">
        <DetailRow label="Granted">{fmtDay(g.grantDate)}</DetailRow>
        <DetailRow label="Vesting starts">{fmtDay(g.vestingStartDate)}</DetailRow>
        <DetailRow label="Cliff">{g.cliffMonths} {g.cliffMonths === 1 ? "month" : "months"} ({fmtDay(cliff)})</DetailRow>
        <DetailRow label="Fully vested">{fmtDay(end)} ({g.vestingYears} {g.vestingYears === 1 ? "year" : "years"})</DetailRow>
        {g.exercisePrice != null && <DetailRow label="Exercise price">{fmtMoney(g.exercisePrice)} per unit</DetailRow>}
        {g.exercisePrice != null && g.vestedUnits > 0 && !cancelled && <DetailRow label="Cost to exercise vested">{fmtMoney(g.exercisePrice * g.vestedUnits)}</DetailRow>}
      </div>
    </Card>
  );
}
