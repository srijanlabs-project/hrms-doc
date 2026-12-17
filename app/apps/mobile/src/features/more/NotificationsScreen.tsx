import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, CalendarDays, CheckCheck, FileWarning, Laptop, LifeBuoy, Receipt, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet, apiPost } from "@/lib/api/client";
import type { AppNotification, Bootstrap } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { relativeTime } from "@/lib/format";
import { Button, EmptyState, ErrorState, ListCard, LoadingList, Screen, Segmented, useToast } from "@/ui/kit";

/** GET /notifications → { items (latest 20, newest first), unreadCount } */
interface NotificationList {
  items: AppNotification[];
  unreadCount: number;
}

/** Web paths the server puts in `linkPath` → the mobile routes that exist. Unknown paths deliberately map to null (stay put). */
const ROUTES: Record<string, string> = {
  "/approvals": "/approvals",
  "/leave": "/leave",
  "/payslips": "/payslips",
  "/attendance": "/attendance",
  "/expenses": "/expenses",
  "/assets": "/assets",
  "/resignation": "/resignation",
  "/travel": "/travel",
};

function routeFor(n: AppNotification, canApprove: boolean, isManager: boolean): string | null {
  // An approver's "new claim/leave to review" is actioned in Approvals, not in their own expense list.
  if (n.type.endsWith(".submitted") && canApprove && (/^(expense|leave|attendance|exit|asset)\./.test(n.type))) return "/approvals";
  if (n.type === "payroll.payslip.available") return "/payslips";
  if (!n.linkPath) return null;
  const path = n.linkPath.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
  if (path === "/team") return isManager ? "/team" : null;
  return ROUTES[path] ?? null;
}

function iconFor(type: string) {
  if (type.startsWith("leave.")) return CalendarDays;
  if (type.startsWith("expense.") || type.startsWith("travel.")) return Receipt;
  if (type.startsWith("payroll.")) return Wallet;
  if (type.startsWith("helpdesk.")) return LifeBuoy;
  if (type.startsWith("asset.") || type.startsWith("license.")) return Laptop;
  if (type.startsWith("performance.") || type.startsWith("calibration.")) return TrendingUp;
  if (/expir|overdue|ending/.test(type)) return FileWarning;
  if (type.startsWith("experience.")) return Sparkles;
  return Bell;
}

export function NotificationsScreen() {
  const { me } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const q = useQuery({ queryKey: ["notifications"], queryFn: () => apiGet<NotificationList>("/notifications"), refetchOnMount: "always" });
  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const unread = q.data?.unreadCount ?? 0;
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const visible = filter === "unread" ? items.filter((n) => !n.readAt) : items;

  /** Optimistically flips the list + badge, rolls back on failure, and always re-syncs the bootstrap counts afterwards. */
  const patch = (fn: (l: NotificationList) => NotificationList, bootstrapDelta: (unreadBefore: number) => number) => {
    const prev = qc.getQueryData<NotificationList>(["notifications"]);
    if (prev) {
      qc.setQueryData<NotificationList>(["notifications"], fn(prev));
      qc.setQueryData<Bootstrap>(["bootstrap"], (b) => (b ? { ...b, counts: { ...b.counts, unreadNotifications: Math.max(0, b.counts.unreadNotifications - bootstrapDelta(prev.unreadCount)) } } : b));
    }
    return prev;
  };
  const settle = () => {
    void qc.invalidateQueries({ queryKey: ["bootstrap"] });
    void qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => apiPost(`/notifications/${id}/read`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["notifications"] });
      const target = qc.getQueryData<NotificationList>(["notifications"])?.items.find((n) => n.id === id);
      if (!target || target.readAt) return { prev: undefined };
      const prev = patch(
        (l) => ({ items: l.items.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)), unreadCount: Math.max(0, l.unreadCount - 1) }),
        () => 1,
      );
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(["notifications"], ctx.prev);
    },
    onSettled: settle,
  });

  const markAll = useMutation({
    mutationFn: () => apiPost("/notifications/read-all"),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["notifications"] });
      const now = new Date().toISOString();
      const prev = patch((l) => ({ items: l.items.map((n) => ({ ...n, readAt: n.readAt ?? now })), unreadCount: 0 }), (before) => before);
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["notifications"], ctx.prev);
      toast.error(e instanceof Error ? e.message : "Couldn't mark notifications as read.");
    },
    onSuccess: () => toast.success("All caught up"),
    onSettled: settle,
  });

  const open = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n.id);
    const to = me ? routeFor(n, me.capabilities.canApprove, me.capabilities.isManager) : null;
    if (to) nav(to);
  };

  return (
    <Screen
      title="Notifications"
      subtitle={unread > 0 ? `${unread} unread` : undefined}
      back
      right={
        unread > 0 ? (
          <Button variant="ghost" size="sm" className="mr-1 !h-11" loading={markAll.isPending} onClick={() => markAll.mutate()}>
            <CheckCheck size={16} /> Mark all read
          </Button>
        ) : undefined
      }
    >
      {q.isLoading ? (
        <LoadingList rows={6} />
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={<BellOff size={26} />} title="You're all caught up" hint="Approvals, leave decisions and payslip alerts will show up here." />
      ) : (
        <>
        <Segmented<"all" | "unread"> value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread", badge: unread }]} />
        {visible.length === 0 ? (
          <EmptyState icon={<BellOff size={26} />} title="No unread notifications" hint="You've read everything. Switch to All to see earlier ones." />
        ) : (
        <ListCard>
          {visible.map((n) => {
            const Icon = iconFor(n.type);
            const isUnread = !n.readAt;
            const target = me ? routeFor(n, me.capabilities.canApprove, me.capabilities.isManager) : null;
            return (
              <button
                key={n.id}
                onClick={() => open(n)}
                aria-label={`${isUnread ? "Unread: " : ""}${n.title}`}
                className={`flex min-h-[64px] w-full items-start gap-3 px-4 py-3 text-left active:bg-brand-50/80 ${isUnread ? "bg-brand-50/70" : ""}`}
              >
                <span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${isUnread ? "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white" : "bg-brand-100/60 text-brand-700/70"}`}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className={`text-[15px] leading-snug ${isUnread ? "font-semibold" : "font-medium text-ink/70"}`}>{n.title}</span>
                    <span className="mt-0.5 flex shrink-0 items-center gap-1.5 text-[12px] text-muted">
                      {relativeTime(n.createdAt)}
                      {isUnread && <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />}
                    </span>
                  </span>
                  <span className={`mt-0.5 block text-[13px] leading-snug ${isUnread ? "text-ink/80" : "text-muted"}`}>{n.body}</span>
                  {target && <span className="mt-1 block text-[12px] font-semibold text-brand-700">View</span>}
                </span>
              </button>
            );
          })}
        </ListCard>
        )}
        </>
      )}
    </Screen>
  );
}
