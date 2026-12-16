import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare, Plus } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Screen, Segmented } from "@/ui/kit";
import { CHECKINS_KEY, CheckInSheet, ScheduleSheet, whenLabel } from "./CheckInSheets";
import { cx, daysFromToday, QueryView, retryUnlessForbidden, StatusPill } from "./shared";
import type { CheckIn } from "./types";

type Tab = "upcoming" | "past";

function CheckInCard({ ci, myEmployeeId, onOpen }: { ci: CheckIn; myEmployeeId: string; onOpen: () => void }) {
  const iAmManager = ci.managerId === myEmployeeId;
  const other = iAmManager ? ci.employee : ci.manager;
  const days = daysFromToday(ci.scheduledDate) ?? 0;
  const overdue = ci.status === "Scheduled" && days < 0;
  const today = ci.status === "Scheduled" && days === 0;
  return (
    <Card onClick={onOpen}>
      <div className="flex items-center gap-3.5">
        <div className={cx("grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-center leading-none", today ? "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white" : "bg-brand-100/80 text-brand-800")}>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{fmtDate(ci.scheduledDate, { month: "short" })}</p>
            <p className="mt-0.5 text-[22px] font-bold">{fmtDate(ci.scheduledDate, { day: "numeric" })}</p>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{other.legalName}</p>
          <p className="truncate text-[13px] text-muted">
            {iAmManager ? "Your report" : "Your manager"} · {whenLabel(ci.scheduledDate)}
          </p>
          {ci.agenda && <p className="mt-0.5 truncate text-[13px] text-ink/70">{ci.agenda}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill status={ci.status} />
          {overdue && iAmManager && <Badge tone="amber">Wrap up</Badge>}
        </div>
      </div>
    </Card>
  );
}

export function CheckInsScreen() {
  const { me } = useAuth();
  const [tab, setTab] = useState<Tab>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const isManager = !!me?.capabilities.isManager;
  const myId = me?.employee.id ?? "";

  const q = useQuery({ queryKey: [...CHECKINS_KEY, "mine"], queryFn: () => apiGet<CheckIn[]>("/performance/check-ins/mine"), retry: retryUnlessForbidden });

  return (
    <Screen
      title="1:1 check-ins"
      back
      right={
        isManager ? (
          <button aria-label="Schedule a 1:1" onClick={() => setScheduling(true)} className="mr-1 grid h-11 w-11 place-items-center rounded-full bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white shadow-[0_3px_10px_rgba(107,143,58,0.35)] active:brightness-95">
            <Plus size={22} />
          </button>
        ) : undefined
      }
    >
      <QueryView q={q} rows={3} rowClass="h-[92px]">
        {(all) => {
          const upcoming = all.filter((c) => c.status === "Scheduled").sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
          const past = all.filter((c) => c.status !== "Scheduled").sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
          const list = tab === "upcoming" ? upcoming : past;
          const selected = all.find((c) => c.id === openId) ?? null;
          return (
            <>
              <Segmented<Tab>
                value={tab}
                onChange={setTab}
                options={[
                  { value: "upcoming", label: "Upcoming", badge: upcoming.length },
                  { value: "past", label: "History" },
                ]}
              />
              {list.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<MessagesSquare size={26} />}
                    title={tab === "upcoming" ? "No 1:1s scheduled" : "No past check-ins"}
                    hint={tab === "upcoming" ? (isManager ? "Regular 1:1s keep your team aligned. Schedule one with a direct report." : "Your manager will schedule 1:1s here — you can add agenda points before each one.") : "Completed and cancelled check-ins will be listed here."}
                    action={
                      tab === "upcoming" && isManager ? (
                        <Button size="sm" variant="secondary" onClick={() => setScheduling(true)}>
                          Schedule a 1:1
                        </Button>
                      ) : undefined
                    }
                  />
                </Card>
              ) : (
                list.map((c) => <CheckInCard key={c.id} ci={c} myEmployeeId={myId} onOpen={() => setOpenId(c.id)} />)
              )}
              <CheckInSheet checkIn={selected} myEmployeeId={myId} onClose={() => setOpenId(null)} />
            </>
          );
        }}
      </QueryView>
      {isManager && <ScheduleSheet open={scheduling} onClose={() => setScheduling(false)} />}
    </Screen>
  );
}
