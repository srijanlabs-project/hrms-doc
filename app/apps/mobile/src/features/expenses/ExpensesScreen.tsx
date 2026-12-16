import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bed, Car, CircleEllipsis, Fuel, Paperclip, Plane, Plus, Receipt, ShoppingBag, Utensils } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, fmtMoney } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, ListCard, ListRow, LoadingList, Notice, Screen, Segmented, Sheet, useToast } from "@/ui/kit";
import { ClaimForm } from "./ClaimForm";
import { categoryLabel, type Claim } from "./types";

const ICONS: Record<string, JSX.Element> = {
  Travel: <Plane size={18} />,
  Lodging: <Bed size={18} />,
  Meals: <Utensils size={18} />,
  Transport: <Car size={18} />,
  Mileage: <Fuel size={18} />,
  OfficeSupplies: <ShoppingBag size={18} />,
  Other: <CircleEllipsis size={18} />,
};

const TONE: Record<string, "amber" | "green" | "blue" | "red" | "gray"> = { Pending: "amber", Approved: "green", Paid: "blue", Rejected: "red", Cancelled: "gray" };
const StatusPill = ({ status }: { status: string }) => <Badge tone={TONE[status] ?? "gray"}>{status}</Badge>;

type Filter = "all" | "open" | "done";
type Tab = "apply" | "claims";

export function ExpensesScreen() {
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<Claim | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  // `?new=1` (home shortcut / deep link) lands on Apply, which is also the default tab.
  const tab: Tab = params.get("tab") === "claims" ? "claims" : "apply";
  const setTab = (t: Tab) => setParams(t === "claims" ? { tab: "claims" } : {}, { replace: true });

  const q = useQuery({ queryKey: ["expenses", "mine"], queryFn: () => apiGet<Claim[]>("/expense/claims/my"), refetchOnMount: "always" });

  const claims = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [q.data]);
  const totals = useMemo(() => {
    const sum = (st: string[]) => claims.filter((c) => st.includes(c.status)).reduce((s, c) => s + c.amount, 0);
    return { pending: sum(["Pending"]), approved: sum(["Approved"]), paid: sum(["Paid"]) };
  }, [claims]);
  const shown = claims.filter((c) => (filter === "all" ? true : filter === "open" ? c.status === "Pending" || c.status === "Approved" : c.status === "Paid" || c.status === "Rejected" || c.status === "Cancelled"));
  const pendingCount = claims.filter((c) => c.status === "Pending").length;

  return (
    <Screen title="Reimbursement" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "apply", label: "Apply" },
          { value: "claims", label: "My Claims", badge: pendingCount },
        ]}
      />

      {tab === "apply" ? (
        <ClaimForm onViewClaims={() => setTab("claims")} />
      ) : q.isLoading ? (
        <LoadingList rows={5} />
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
      ) : claims.length === 0 ? (
        <EmptyState icon={<Receipt size={26} />} title="No expense claims" hint="Claim back what you spent for work — snap the receipt and submit in under a minute." action={<Button onClick={() => setTab("apply")}><Plus size={18} /> New claim</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: "Pending", value: totals.pending, cls: "text-[#8a5a0b]" },
              { label: "Approved", value: totals.approved, cls: "text-brand-700" },
              { label: "Paid", value: totals.paid, cls: "text-ink" },
            ].map((t) => (
              <div key={t.label} className="glass rounded-2xl p-3">
                <p className="text-[12px] font-medium text-muted">{t.label}</p>
                <p className={`mt-0.5 truncate text-[16px] font-bold tabular-nums ${t.cls}`}>{fmtMoney(t.value)}</p>
              </div>
            ))}
          </div>
          <Segmented<Filter> value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "open", label: "Open" }, { value: "done", label: "Closed" }]} />
          {shown.length === 0 ? (
            <EmptyState title="Nothing here" hint="No claims match this filter." />
          ) : (
            <ListCard>
              {shown.map((c) => (
                <ListRow
                  key={c.id}
                  icon={ICONS[c.category] ?? <Receipt size={18} />}
                  title={c.merchant || categoryLabel(c.category)}
                  subtitle={
                    <span className="inline-flex items-center gap-1.5">
                      {categoryLabel(c.category)} · {fmtDate(c.expenseDate, { day: "numeric", month: "short" })}
                      {c.receiptFile && <Paperclip size={12} aria-label="Receipt attached" />}
                    </span>
                  }
                  meta={
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[15px] font-semibold tabular-nums">{fmtMoney(c.amount)}</span>
                      <StatusPill status={c.status} />
                    </div>
                  }
                  onClick={() => setSelected(c)}
                />
              ))}
            </ListCard>
          )}
        </>
      )}

      <ClaimSheet claim={selected} onClose={() => setSelected(null)} />
    </Screen>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

function ClaimSheet({ claim, onClose }: { claim: Claim | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  const cancel = useMutation({
    mutationFn: (id: string) => apiPost(`/expense/claims/${id}/cancel`),
    onSuccess: () => {
      toast.success("Claim cancelled");
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      setConfirming(false);
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't cancel the claim."),
  });

  if (!claim) return null;
  const close = () => { setConfirming(false); onClose(); };
  return (
    <Sheet open onClose={close} title={claim.merchant || categoryLabel(claim.category)}>
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtMoney(claim.amount)}</p>
          <StatusPill status={claim.status} />
        </div>
      </Card>
      {claim.policyViolation && <Notice tone="amber">{claim.policyViolation}</Notice>}
      {claim.status === "Rejected" && claim.decisionNote && <Notice tone="red"><span className="font-semibold">Reason: </span>{claim.decisionNote}</Notice>}
      {claim.status !== "Rejected" && claim.decisionNote && <Notice><span className="font-semibold">Approver note: </span>{claim.decisionNote}</Notice>}
      <div className="divide-y divide-line/70">
        <Row label="Category">{categoryLabel(claim.category)}</Row>
        <Row label="Expense date">{fmtDate(claim.expenseDate)}</Row>
        {claim.merchant && <Row label="Merchant">{claim.merchant}</Row>}
        {claim.distanceKm != null && <Row label="Distance">{claim.distanceKm} km{claim.vehicleType ? ` · ${claim.vehicleType}` : ""}</Row>}
        {claim.gstAmount != null && <Row label="GST">{fmtMoney(claim.gstAmount)}{claim.gstNumber ? ` · ${claim.gstNumber}` : ""}</Row>}
        {claim.businessPurpose && <Row label="Purpose">{claim.businessPurpose}</Row>}
        <Row label="Receipt">{claim.receiptFile ? claim.receiptFile.originalName : "None"}</Row>
        <Row label="Submitted">{fmtDate(claim.createdAt)}</Row>
        {claim.decidedAt && <Row label="Decided">{fmtDate(claim.decidedAt)}</Row>}
        {claim.paidAt && <Row label="Paid on">{fmtDate(claim.paidAt)}</Row>}
      </div>
      {claim.status === "Pending" &&
        (confirming ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Keep claim</Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(claim.id)}>Yes, cancel</Button>
          </div>
        ) : (
          <Button block variant="secondary" onClick={() => setConfirming(true)}>Cancel this claim</Button>
        ))}
    </Sheet>
  );
}
