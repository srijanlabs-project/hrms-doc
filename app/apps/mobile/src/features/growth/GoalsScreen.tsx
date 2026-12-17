import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Plus, Target, Users } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Badge, Button, Card, EmptyState, Notice, Screen, Segmented, SectionTitle } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { CreateGoalSheet, dueLabel, GoalDetailSheet, goalTone } from "./GoalSheets";
import { nameOf, ProgressBar, QueryView, retryUnlessForbidden, useRoster } from "./shared";
import type { Goal } from "./types";

type Tab = "mine" | "team";

/** Weight-weighted average; falls back to a plain average when no goal carries weight. */
function overall(goals: Goal[]) {
  if (goals.length === 0) return 0;
  const totalW = goals.reduce((n, g) => n + g.weight, 0);
  if (totalW === 0) return Math.round(goals.reduce((n, g) => n + g.progress, 0) / goals.length);
  return Math.round(goals.reduce((n, g) => n + g.progress * g.weight, 0) / totalW);
}

function GoalCard({ goal, onOpen }: { goal: Goal; onOpen: () => void }) {
  const due = dueLabel(goal);
  const done = goal.status !== "Active";
  const krDone = goal.keyResults.filter((k) => k.targetValue > 0 && k.currentValue >= k.targetValue).length;
  return (
    <Card onClick={onOpen}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{goal.title}</h3>
        {done ? (
          <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold text-brand-700">
            <CheckCircle2 size={16} /> {goal.status}
          </span>
        ) : (
          <span className="shrink-0 text-[20px] font-bold leading-none tracking-tight text-brand-800">{goal.progress}%</span>
        )}
      </div>
      <div className="mt-3">
        <ProgressBar value={goal.progress} tone={goalTone(goal)} label={`${goal.title} progress`} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {due && <Badge tone={due.tone}>{due.text}</Badge>}
        {goal.keyResults.length > 0 && (
          <Badge tone="blue">
            {krDone}/{goal.keyResults.length} key results
          </Badge>
        )}
        {goal.weight > 0 && <Badge tone="gray">Weight {goal.weight}%</Badge>}
      </div>
    </Card>
  );
}

function Summary({ goals }: { goals: Goal[] }) {
  const active = goals.filter((g) => g.status === "Active");
  const completed = goals.filter((g) => g.status === "Completed").length;
  const pct = overall(goals.filter((g) => g.status !== "Closed"));
  const weightSum = active.reduce((n, g) => n + g.weight, 0);
  return (
    <>
      <Card>
        <div className="flex items-center gap-4">
          <Donut size={116} stroke={12} segments={pct > 0 ? [{ value: pct, color: "#6b8f3a" }, { value: 100 - pct, color: "transparent" }] : []}>
            <div>
              <p className="text-[28px] font-bold leading-none tracking-tight">{pct}%</p>
              <p className="mt-1 text-[11px] text-muted">Overall</p>
            </div>
          </Donut>
          <div className="min-w-0 flex-1 space-y-2.5 text-[14px]">
            <div className="flex items-center justify-between">
              <span className="text-ink/75">Active</span>
              <span className="font-semibold">{active.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink/75">Completed</span>
              <span className="font-semibold">{completed}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink/75">Weight used</span>
              <span className={`font-semibold ${weightSum > 100 ? "text-red-600" : ""}`}>{weightSum}%</span>
            </div>
          </div>
        </div>
      </Card>
      {weightSum > 100 && <Notice tone="amber">Your active goal weights add up to {weightSum}%. Consider rebalancing so they total 100%.</Notice>}
    </>
  );
}

function MyGoals({ onCreate }: { onCreate: () => void }) {
  const q = useQuery({ queryKey: ["growth", "goals", "mine"], queryFn: () => apiGet<Goal[]>("/performance/goals/my"), retry: retryUnlessForbidden });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <QueryView q={q} rows={3} rowClass="h-28">
      {(all) => {
        const goals = [...all].sort((a, b) => Number(a.status !== "Active") - Number(b.status !== "Active") || b.createdAt.localeCompare(a.createdAt));
        const selected = goals.find((g) => g.id === openId) ?? null;
        const active = goals.filter((g) => g.status === "Active");
        const finished = goals.filter((g) => g.status !== "Active");
        return (
          <>
            {goals.length > 0 && <Summary goals={goals} />}
            <Button block onClick={onCreate}>
              <Plus size={20} />
              New goal
            </Button>

            {goals.length === 0 ? (
              <Card>
                <EmptyState icon={<Target size={26} />} title="No goals yet" hint="Set a goal for this cycle, then break it into key results to track it." />
              </Card>
            ) : (
              <>
                {active.length > 0 && <SectionTitle>Active</SectionTitle>}
                {active.map((g) => (
                  <GoalCard key={g.id} goal={g} onOpen={() => setOpenId(g.id)} />
                ))}
                {finished.length > 0 && <SectionTitle>Finished</SectionTitle>}
                {finished.map((g) => (
                  <GoalCard key={g.id} goal={g} onOpen={() => setOpenId(g.id)} />
                ))}
              </>
            )}
            <GoalDetailSheet goal={selected} onClose={() => setOpenId(null)} />
          </>
        );
      }}
    </QueryView>
  );
}

function TeamGoals() {
  const roster = useRoster(true);
  const q = useQuery({ queryKey: ["growth", "goals", "team"], queryFn: () => apiGet<Goal[]>("/performance/goals/team"), retry: retryUnlessForbidden });
  const [openId, setOpenId] = useState<string | null>(null);

  const byPerson = useMemo(() => {
    const map = new Map<string, Goal[]>();
    for (const g of q.data ?? []) map.set(g.employeeId, [...(map.get(g.employeeId) ?? []), g]);
    return [...map.entries()];
  }, [q.data]);

  return (
    <QueryView q={q} rows={3} rowClass="h-28" forbiddenHint="Team goals are available to managers.">
      {(goals) => {
        const selected = goals.find((g) => g.id === openId) ?? null;
        if (goals.length === 0) {
          return (
            <Card>
              <EmptyState icon={<Users size={26} />} title="No team goals yet" hint="When your direct reports set goals, you'll see their progress here." />
            </Card>
          );
        }
        return (
          <>
            {byPerson.map(([empId, list]) => {
              const name = list[0]?.employee?.legalName ?? nameOf(roster.data, empId);
              return (
                <div key={empId} className="space-y-3">
                  <div className="flex items-center gap-3 px-1 pt-2">
                    <Avatar name={name} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{name}</p>
                      <p className="text-[12px] text-muted">
                        {list.length} {list.length === 1 ? "goal" : "goals"} · {overall(list.filter((g) => g.status !== "Closed"))}% overall
                      </p>
                    </div>
                  </div>
                  {list.map((g) => (
                    <GoalCard key={g.id} goal={g} onOpen={() => setOpenId(g.id)} />
                  ))}
                </div>
              );
            })}
            <GoalDetailSheet goal={selected} readOnly owner={selected ? (selected.employee?.legalName ?? nameOf(roster.data, selected.employeeId)) : undefined} onClose={() => setOpenId(null)} />
          </>
        );
      }}
    </QueryView>
  );
}

export function GoalsScreen() {
  const { me } = useAuth();
  const [tab, setTab] = useState<Tab>("mine");
  const [creating, setCreating] = useState(false);
  const isManager = !!me?.capabilities.isManager;

  return (
    <Screen title="Goals & OKRs" back>
      {isManager && (
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "mine", label: "My goals" },
            { value: "team", label: "Team" },
          ]}
        />
      )}
      {tab === "mine" || !isManager ? <MyGoals onCreate={() => setCreating(true)} /> : <TeamGoals />}
      <CreateGoalSheet open={creating} onClose={() => setCreating(false)} />
    </Screen>
  );
}
