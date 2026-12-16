import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Gift, History, Sparkles } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ListCard, ListRow, Sheet, SectionTitle, Skeleton, useToast } from "@/ui/kit";
import { errMsg, QueryError } from "./shared";
import type { Redemption, RewardBalance, RewardItem } from "./types";

const BALANCE_KEY = ["engage", "rewards", "balance"] as const;
const CATALOG_KEY = ["engage", "rewards", "catalog"] as const;
const MINE_KEY = ["engage", "rewards", "mine"] as const;

const STATUS_TONE = { Requested: "amber", Fulfilled: "green", Cancelled: "red" } as const;
const STATUS_LABEL: Record<string, string> = { Requested: "Requested", Fulfilled: "Ready", Cancelled: "Cancelled" };

const pts = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "pt" : "pts"}`;

export function RewardsView({ onGiveKudos }: { onGiveKudos: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [target, setTarget] = useState<RewardItem | null>(null);

  const balance = useQuery({ queryKey: BALANCE_KEY, queryFn: () => apiGet<RewardBalance>("/experience/rewards/balance"), refetchOnMount: "always" });
  const catalog = useQuery({ queryKey: CATALOG_KEY, queryFn: () => apiGet<RewardItem[]>("/experience/rewards/catalog") });
  const mine = useQuery({ queryKey: MINE_KEY, queryFn: () => apiGet<Redemption[]>("/experience/rewards/redemptions/mine"), refetchOnMount: "always" });

  const available = balance.data?.pointsAvailable ?? 0;

  const redeem = useMutation({
    mutationFn: (item: RewardItem) => apiPost<Redemption>(`/experience/rewards/redemptions/${item.id}`),
    onSuccess: (_r, item) => {
      qc.setQueryData<RewardBalance>(BALANCE_KEY, (b) => (b ? { ...b, pointsSpent: b.pointsSpent + item.pointsCost, pointsAvailable: b.pointsAvailable - item.pointsCost } : b));
      toast.success(`Requested: ${item.name}. HR will confirm it soon.`);
      setTarget(null);
    },
    onError: (e) => {
      toast.error(errMsg(e));
      void qc.invalidateQueries({ queryKey: BALANCE_KEY }); // the balance may have changed under us
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: BALANCE_KEY });
      void qc.invalidateQueries({ queryKey: MINE_KEY });
    },
  });

  return (
    <div className="space-y-3">
      {balance.isLoading ? (
        <Skeleton className="h-36" />
      ) : balance.isError ? (
        <QueryError error={balance.error} onRetry={() => void balance.refetch()} what="Rewards" />
      ) : (
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7ba044] via-brand-600 to-brand-800 p-5 text-white shadow-[0_10px_28px_rgba(63,90,34,0.3)]">
          <Sparkles size={110} className="absolute -right-5 -top-4 text-white/10" aria-hidden />
          <p className="text-[13px] font-medium text-white/80">Your reward points</p>
          <p className="mt-1 text-[44px] font-extrabold leading-none tracking-tight" aria-label={`${available} points available`}>{available.toLocaleString("en-IN")}</p>
          <p className="mt-2 text-[13px] text-white/80">
            Earned {(balance.data?.pointsReceived ?? 0).toLocaleString("en-IN")} · Spent {(balance.data?.pointsSpent ?? 0).toLocaleString("en-IN")}
          </p>
          <button onClick={onGiveKudos} className="mt-3 min-h-11 rounded-full bg-white/20 px-4 text-[13px] font-semibold active:bg-white/30">
            Earn more by recognising a teammate
          </button>
        </div>
      )}

      <SectionTitle>Rewards catalog</SectionTitle>
      {catalog.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : catalog.isError ? (
        <QueryError error={catalog.error} onRetry={() => void catalog.refetch()} what="The rewards catalog" />
      ) : !catalog.data?.length ? (
        <EmptyState icon={<Gift size={26} />} title="No rewards yet" hint="HR hasn't added anything to redeem yet. Your points keep adding up in the meantime." />
      ) : (
        catalog.data.map((item) => {
          const short = item.pointsCost - available;
          const can = short <= 0;
          return (
            <Card key={item.id}>
              <div className="flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">
                  <Gift size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold leading-tight">{item.name}</p>
                  {item.description && <p className="mt-0.5 text-[13px] leading-snug text-muted">{item.description}</p>}
                  <p className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-brand-800">
                    <Coins size={14} /> {pts(item.pointsCost)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-[12px] text-muted">{can ? "You can afford this" : `${pts(short)} to go`}</p>
                <Button size="sm" className="!h-11 min-w-28" disabled={!can || balance.isLoading} onClick={() => setTarget(item)}>
                  Redeem
                </Button>
              </div>
            </Card>
          );
        })
      )}

      {(mine.data?.length ?? 0) > 0 && (
        <>
          <SectionTitle>My redemptions</SectionTitle>
          <ListCard>
            {mine.data!.map((r) => (
              <ListRow
                key={r.id}
                icon={<History size={18} />}
                title={r.rewardItem.name}
                subtitle={`${pts(r.pointsSpent)} · ${fmtDate(r.createdAt)}`}
                meta={<Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE] ?? "gray"}>{STATUS_LABEL[r.status] ?? r.status}</Badge>}
              />
            ))}
          </ListCard>
        </>
      )}
      {mine.isError && <QueryError error={mine.error} onRetry={() => void mine.refetch()} what="Your redemptions" />}

      <Sheet open={!!target} onClose={() => (redeem.isPending ? undefined : setTarget(null))} title="Redeem reward">
        {target && (
          <>
            <div className="flex items-center gap-3 rounded-2xl bg-brand-50/80 p-3.5">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700">
                <Gift size={22} />
              </div>
              <div className="min-w-0">
                <p className="text-[16px] font-semibold leading-tight">{target.name}</p>
                <p className="text-[13px] text-muted">{pts(target.pointsCost)}</p>
              </div>
            </div>
            <p className="text-[14px] leading-snug text-ink/80">
              This will use <b>{pts(target.pointsCost)}</b> of your {available.toLocaleString("en-IN")}, leaving {Math.max(0, available - target.pointsCost).toLocaleString("en-IN")}. HR confirms each request, and a cancelled one returns your points.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" className="flex-1" disabled={redeem.isPending} onClick={() => setTarget(null)}>Not now</Button>
              <Button className="flex-1" loading={redeem.isPending} onClick={() => redeem.mutate(target)}>Confirm</Button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
