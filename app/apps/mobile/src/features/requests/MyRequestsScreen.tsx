import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronRight, ClipboardList, Plane, Receipt } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { fmtDate, fmtMoney, relativeTime } from "@/lib/format";
import { fmtRange, type LeaveRequest } from "@/features/leave/leave-utils";
import { Card, EmptyState, ErrorState, LoadingList, Screen, Segmented, Sheet, StatusBadge } from "@/ui/kit";

/** Shape of GET /ess/requests/mine (apps/api/src/requests-hub). */
interface UnifiedRequest {
  id: string;
  sourceType: "Leave" | "Expense" | "Travel";
  title: string;
  status: string;
  submittedAt: string;
  linkPath: string;
}

interface ExpenseClaim { id: string; category: string; amount: number; expenseDate: string; merchant: string | null; businessPurpose: string | null; decisionNote: string | null }
interface TravelRequest { id: string; tripType: string; origin: string; destination: string; startDate: string; endDate: string; estimatedCost: number | null; purpose: string | null; decisionNote: string | null }

type Filter = "all" | "leave" | "claims" | "others";
const FILTER_OF: Record<UnifiedRequest["sourceType"], Exclude<Filter, "all">> = { Leave: "leave", Expense: "claims", Travel: "others" };
const spaced = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
const errMsg = (e: unknown) => (e as { friendly?: string; message?: string } | null)?.friendly ?? (e as Error | null)?.message ?? "Please try again.";

interface Row {
  req: UnifiedRequest;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  lines: [string, string][];
  note?: string | null;
  decisionNote?: string | null;
}

/** Fallback text from the hub title when the detail record can't be matched, e.g. "Casual Leave (2 days)". */
const hubTitle = (t: string) => t.replace(/\s*\(.*\)\s*$/, "");

export function MyRequestsScreen() {
  const nav = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Row | null>(null);

  const hub = useQuery({ queryKey: ["requests", "mine"], queryFn: () => apiGet<UnifiedRequest[]>("/ess/requests/mine"), staleTime: 15_000 });
  const summary = useQuery({ queryKey: ["requests", "summary"], queryFn: () => apiGet<{ total: number; pending: number }>("/ess/requests/mine/summary"), staleTime: 15_000 });

  // The hub only returns a one-line title; enrich with dates / amounts from each module's own "my" list (best effort).
  const [leave, expense, travel] = useQueries({
    queries: [
      { queryKey: ["leave", "my"], queryFn: () => apiGet<LeaveRequest[]>("/leave/requests/my"), staleTime: 30_000 },
      { queryKey: ["expenses", "my-claims-lite"], queryFn: () => apiGet<ExpenseClaim[]>("/expense/claims/my"), staleTime: 30_000 },
      { queryKey: ["travel", "my-lite"], queryFn: () => apiGet<TravelRequest[]>("/travel/requests/my"), staleTime: 30_000 },
    ],
  });

  const rows = useMemo<Row[]>(() => {
    const L = new Map((leave.data ?? []).map((r) => [r.id, r]));
    const E = new Map((expense.data ?? []).map((r) => [r.id, r]));
    const T = new Map((travel.data ?? []).map((r) => [r.id, r]));
    return (hub.data ?? []).map<Row>((req) => {
      if (req.sourceType === "Leave") {
        const d = L.get(req.id);
        return {
          req,
          icon: <CalendarDays size={20} />,
          title: d ? `${d.leaveType} Leave` : hubTitle(req.title),
          subtitle: d ? fmtRange(d.startDate, d.endDate) : req.title.match(/\((.*)\)/)?.[1] ?? "",
          lines: d ? [["Dates", fmtRange(d.startDate, d.endDate)], ["Duration", `${d.days} ${d.days === 1 ? "day" : "days"}`]] : [],
          note: d?.reason,
          decisionNote: d?.decisionNote,
        };
      }
      if (req.sourceType === "Expense") {
        const d = E.get(req.id);
        return {
          req,
          icon: <Receipt size={20} />,
          title: "Reimbursement",
          subtitle: d ? `${fmtMoney(d.amount)} · ${spaced(d.category)}` : req.title.replace(/\s*Claim\s*/, " "),
          lines: d ? [["Amount", fmtMoney(d.amount)], ["Category", spaced(d.category)], ["Expense date", fmtDate(d.expenseDate)], ...(d.merchant ? ([["Merchant", d.merchant]] as [string, string][]) : [])] : [],
          note: d?.businessPurpose,
          decisionNote: d?.decisionNote,
        };
      }
      const d = T.get(req.id);
      return {
        req,
        icon: <Plane size={20} />,
        title: d ? `Travel to ${d.destination}` : hubTitle(req.title),
        subtitle: d ? `${fmtRange(d.startDate, d.endDate)} · ${spaced(d.tripType)}` : "",
        lines: d ? [["Route", `${d.origin} → ${d.destination}`], ["Dates", fmtRange(d.startDate, d.endDate)], ["Trip type", spaced(d.tripType)], ...(d.estimatedCost != null ? ([["Estimated cost", fmtMoney(d.estimatedCost)]] as [string, string][]) : [])] : [],
        note: d?.purpose,
        decisionNote: d?.decisionNote,
      };
    });
  }, [hub.data, leave.data, expense.data, travel.data]);

  const shown = rows.filter((r) => filter === "all" || FILTER_OF[r.req.sourceType] === filter);

  const onTap = (row: Row) => {
    if (row.req.sourceType === "Leave") nav("/leave");
    else if (row.req.sourceType === "Expense") nav("/expenses");
    else setOpen(row); // no travel screen on mobile yet — show a detail sheet
  };

  return (
    <Screen title="My Requests" back subtitle={summary.data ? `${summary.data.total} total · ${summary.data.pending} pending` : undefined}>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "leave", label: "Leave" },
          { value: "claims", label: "Claims" },
          { value: "others", label: "Others" },
        ]}
      />

      {hub.isLoading ? (
        <LoadingList rows={5} />
      ) : hub.isError ? (
        <ErrorState message={errMsg(hub.error)} onRetry={() => hub.refetch()} />
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList size={26} />}
            title={filter === "all" ? "No requests yet" : "Nothing here"}
            hint={filter === "all" ? "Leave, reimbursement and travel requests you submit will be tracked here." : `You have no ${filter === "others" ? "other" : filter} requests.`}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((row) => (
            <button key={`${row.req.sourceType}:${row.req.id}`} onClick={() => onTap(row)} className="glass flex w-full items-center gap-3 rounded-[22px] p-3.5 text-left active:bg-white/90">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">{row.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold leading-tight">{row.title}</p>
                <p className="mt-0.5 truncate text-[13px] text-muted">{row.subtitle || relativeTime(row.req.submittedAt)}</p>
              </div>
              <StatusBadge status={row.req.status} />
              <ChevronRight size={18} className="shrink-0 text-muted/60" />
            </button>
          ))}
        </div>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title ?? "Request"}>
        {open && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-muted">Submitted {relativeTime(open.req.submittedAt)}</span>
              <StatusBadge status={open.req.status} />
            </div>
            {open.lines.length > 0 && (
              <div className="divide-y divide-line/70 rounded-2xl border border-line/80 bg-white/70 px-4">
                {open.lines.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                    <span className="text-[13px] text-muted">{k}</span>
                    <span className="text-right text-[14px] font-medium">{v}</span>
                  </div>
                ))}
              </div>
            )}
            {open.note && <p className="rounded-xl bg-brand-50/80 px-3.5 py-3 text-[14px] leading-snug">{open.note}</p>}
            {open.decisionNote && (
              <p className="rounded-xl bg-brand-100/70 px-3.5 py-3 text-[13px] text-brand-800">
                <span className="font-semibold">Approver's note: </span>
                {open.decisionNote}
              </p>
            )}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
