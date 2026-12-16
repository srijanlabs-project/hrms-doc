import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, ChevronRight, Users } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Badge, Card, EmptyState, Screen, Segmented, SectionTitle } from "@/ui/kit";
import { APPRAISALS_KEY, AppraisalSheet, appraisalStatus } from "./AppraisalSheet";
import { FeedbackPanel, useFeedbackRequests } from "./FeedbackPanel";
import { PipCard, PipPanel, PipSheet, useMyPips } from "./PipPanel";
import { QueryView, retryUnlessForbidden, Stars } from "./shared";
import type { Appraisal } from "./types";

type Tab = "appraisals" | "feedback" | "pips";

function MyAppraisalCard({ a, onOpen }: { a: Appraisal; onOpen: () => void }) {
  const st = appraisalStatus(a, "mine");
  const rating = a.status === "Finalized" ? (a.calibratedRating ?? a.managerRating) : a.selfRating;
  return (
    <Card onClick={onOpen}>
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">
          <Award size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold">{a.periodYear} appraisal</p>
          <div className="mt-1 flex items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            {rating !== null && <Stars value={rating} size={14} />}
          </div>
        </div>
        <ChevronRight size={18} className="shrink-0 text-slate-300" />
      </div>
      {st.needsAction && <p className="mt-3 rounded-xl bg-[#fcebc8]/60 px-3 py-2 text-[13px] font-medium text-[#7a4f0a]">Tap to complete your guided self-review — it takes about 3 minutes.</p>}
    </Card>
  );
}

function TeamAppraisalCard({ a, onOpen }: { a: Appraisal; onOpen: () => void }) {
  const st = appraisalStatus(a, "team");
  return (
    <Card onClick={onOpen}>
      <div className="flex items-center gap-3">
        <Avatar name={a.employee.legalName} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{a.employee.legalName}</p>
          <p className="text-[12px] text-muted">{a.periodYear} appraisal</p>
        </div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
    </Card>
  );
}

function AppraisalsPanel({ isManager }: { isManager: boolean }) {
  const mine = useQuery({ queryKey: [...APPRAISALS_KEY, "mine"], queryFn: () => apiGet<Appraisal[]>("/performance/appraisals/my"), retry: retryUnlessForbidden });
  const team = useQuery({ queryKey: [...APPRAISALS_KEY, "team"], queryFn: () => apiGet<Appraisal[]>("/performance/appraisals/team"), enabled: isManager, retry: retryUnlessForbidden });
  const myPips = useMyPips();
  const [open, setOpen] = useState<{ id: string; mode: "mine" | "team" } | null>(null);
  const [pipId, setPipId] = useState<string | null>(null);

  const mineList = [...(mine.data ?? [])].sort((a, b) => b.periodYear - a.periodYear);
  const teamList = [...(team.data ?? [])].sort((a, b) => Number(!appraisalStatus(b, "team").needsAction) - Number(!appraisalStatus(a, "team").needsAction) || b.periodYear - a.periodYear);
  const selected = open ? ((open.mode === "mine" ? mineList : teamList).find((a) => a.id === open.id) ?? null) : null;
  const activePips = (myPips.data ?? []).filter((p) => p.status === "Active");

  return (
    <>
      {activePips.length > 0 && (
        <>
          <SectionTitle>Your improvement plan</SectionTitle>
          {activePips.map((p) => (
            <PipCard key={p.id} pip={p} showPerson={false} onOpen={() => setPipId(p.id)} />
          ))}
          <PipSheet pip={activePips.find((p) => p.id === pipId) ?? null} readOnly onClose={() => setPipId(null)} />
        </>
      )}

      <SectionTitle>My appraisals</SectionTitle>
      <QueryView q={mine} rows={2} rowClass="h-24">
        {() =>
          mineList.length === 0 ? (
            <Card>
              <EmptyState icon={<Award size={26} />} title="No appraisal yet" hint="When HR opens your review cycle, your appraisal will appear here." />
            </Card>
          ) : (
            mineList.map((a) => <MyAppraisalCard key={a.id} a={a} onOpen={() => setOpen({ id: a.id, mode: "mine" })} />)
          )
        }
      </QueryView>

      {isManager && (
        <>
          <SectionTitle>Team appraisals</SectionTitle>
          <QueryView q={team} rows={2} rowClass="h-20" forbiddenHint="Team appraisals are available to managers.">
            {() =>
              teamList.length === 0 ? (
                <Card>
                  <EmptyState icon={<Users size={26} />} title="No team appraisals" hint="Reviews for your direct reports show up here once their cycle opens." />
                </Card>
              ) : (
                teamList.map((a) => <TeamAppraisalCard key={a.id} a={a} onOpen={() => setOpen({ id: a.id, mode: "team" })} />)
              )
            }
          </QueryView>
        </>
      )}

      <AppraisalSheet appraisal={selected} mode={open?.mode ?? "mine"} onClose={() => setOpen(null)} />
    </>
  );
}

export function ReviewsScreen() {
  const { me } = useAuth();
  const isManager = !!me?.capabilities.isManager;
  const [tab, setTab] = useState<Tab>("appraisals");

  // The same queries feed the panels, so these badge counts cost no extra requests.
  const mine = useQuery({ queryKey: [...APPRAISALS_KEY, "mine"], queryFn: () => apiGet<Appraisal[]>("/performance/appraisals/my"), retry: retryUnlessForbidden });
  const team = useQuery({ queryKey: [...APPRAISALS_KEY, "team"], queryFn: () => apiGet<Appraisal[]>("/performance/appraisals/team"), enabled: isManager, retry: retryUnlessForbidden });
  const requests = useFeedbackRequests();

  const appraisalBadge = (mine.data ?? []).filter((a) => appraisalStatus(a, "mine").needsAction).length + (team.data ?? []).filter((a) => appraisalStatus(a, "team").needsAction).length;

  const options: { value: Tab; label: string; badge?: number }[] = [
    { value: "appraisals", label: "Appraisals", badge: appraisalBadge },
    { value: "feedback", label: "360 feedback", badge: requests.data?.length ?? 0 },
    ...(isManager ? [{ value: "pips" as const, label: "PIPs" }] : []),
  ];

  return (
    <Screen title="Reviews & feedback" back>
      <Segmented<Tab> value={tab} onChange={setTab} options={options} />
      {tab === "appraisals" && <AppraisalsPanel isManager={isManager} />}
      {tab === "feedback" && <FeedbackPanel />}
      {tab === "pips" && isManager && <PipPanel />}
    </Screen>
  );
}
