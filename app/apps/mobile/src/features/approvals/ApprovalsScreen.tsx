import { useEffect, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { Card, EmptyState, ErrorState, LoadingList, Screen, Segmented, useToast } from "@/ui/kit";
import { ApprovalCard } from "./ApprovalCard";
import { DecisionSheet, type Decision } from "./DecisionSheet";
import { FETCHERS, KIND_META, type ApprovalItem, type ApprovalKind } from "./approvals-model";

const KINDS: ApprovalKind[] = ["leave", "expense", "travel", "perdiem", "attendance", "exit", "asset"];
const TAB_LABEL: Record<ApprovalKind, string> = { leave: "Leave", expense: "Expense", travel: "Travel", perdiem: "Per diem", attendance: "Attendance", exit: "Exit", asset: "Assets" };
const errMsg = (e: unknown) => (e as { friendly?: string; message?: string } | null)?.friendly ?? (e as Error | null)?.message ?? "Please try again.";

export function ApprovalsScreen() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<ApprovalKind>("leave");
  const [target, setTarget] = useState<{ item: ApprovalItem; decision: Decision } | null>(null);
  const [autoPicked, setAutoPicked] = useState(false);

  const queries = useQueries({
    queries: KINDS.map((k) => ({
      queryKey: ["approvals", k],
      queryFn: FETCHERS[k],
      enabled: !!me?.capabilities.canApprove,
      staleTime: 10_000,
      refetchOnWindowFocus: true,
    })),
  });
  const byKind = Object.fromEntries(KINDS.map((k, i) => [k, queries[i]!])) as Record<ApprovalKind, (typeof queries)[number]>;
  const countOf = (k: ApprovalKind) => byKind[k].data?.length ?? 0;

  // Land on the first tab that actually has something waiting, once all lists have loaded.
  const allSettled = queries.every((q) => !q.isLoading);
  useEffect(() => {
    if (autoPicked || !allSettled) return;
    setAutoPicked(true);
    if (countOf(tab) === 0) {
      const first = KINDS.find((k) => countOf(k) > 0);
      if (first) setTab(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSettled, autoPicked]);

  if (!me) return null;
  if (!me.capabilities.canApprove) {
    return (
      <Screen title="Approvals">
        <EmptyState icon={<CheckCheck size={26} />} title="Nothing to approve" hint="Approvals appear here when you're a manager or an assigned approver." />
      </Screen>
    );
  }

  const total = KINDS.reduce((n, k) => n + countOf(k), 0);
  const current = byKind[tab];
  const items = current.data ?? [];

  const onDone = (item: ApprovalItem, decision: Decision) => {
    // Optimistic removal, then a refetch to stay truthful.
    qc.setQueryData<ApprovalItem[]>(["approvals", item.kind], (old) => old?.filter((i) => i.id !== item.id));
    qc.invalidateQueries({ queryKey: ["approvals", item.kind] });
    qc.invalidateQueries({ queryKey: ["bootstrap"] });
    qc.invalidateQueries({ queryKey: ["leave"] });
    toast.success(`${decision === "approve" ? "Approved" : "Rejected"} · ${item.requesterName}'s ${KIND_META[item.kind].noun}`);
    setTarget(null);
  };

  return (
    <Screen title="Approvals" subtitle={total > 0 ? `${total} waiting for you` : "All caught up"}>
      <Segmented<ApprovalKind> value={tab} onChange={setTab} options={KINDS.map((k) => ({ value: k, label: TAB_LABEL[k], badge: countOf(k) }))} />

      {current.isLoading ? (
        <LoadingList rows={3} />
      ) : current.isError ? (
        <ErrorState message={errMsg(current.error)} onRetry={() => current.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCheck size={28} />}
            title="You're all caught up"
            hint={`No ${KIND_META[tab].noun}s are waiting for your decision.`}
          />
        </Card>
      ) : (
        <>
          {items.map((item) => (
            <ApprovalCard key={`${item.kind}:${item.id}`} item={item} onDecide={(decision) => setTarget({ item, decision })} />
          ))}
        </>
      )}

      <DecisionSheet target={target} onClose={() => setTarget(null)} onDone={onDone} />
    </Screen>
  );
}
