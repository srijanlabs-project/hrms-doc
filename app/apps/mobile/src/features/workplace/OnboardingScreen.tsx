import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, FileUp, PartyPopper } from "lucide-react";
import { Link } from "react-router-dom";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, ListCard, LoadingList, Notice, Screen, SectionTitle, Skeleton, useToast } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { apiPost, ApiError } from "@/lib/api/client";
import { errMsg, getPath, isStatus, useGet } from "./shared";

interface OnboardingTask {
  id: string;
  title: string;
  isBlocking: boolean;
  phase: string; // Preboarding | Onboarding
  status: string; // NotStarted | Completed | Waived
  completedAt: string | null;
}
interface OnboardingCase {
  id: string;
  status: string; // InProgress | ReadyForActivation | Blocked | Activated | Cancelled
  activatedAt: string | null;
  tasks: OnboardingTask[];
}

const PHASE_ORDER = ["Preboarding", "Onboarding"];
const PHASE_HINT: Record<string, string> = { Preboarding: "Before your first day", Onboarding: "Getting you set up" };
const CASE_LABEL: Record<string, string> = { InProgress: "In progress", ReadyForActivation: "Ready to join", Blocked: "Blocked", Activated: "Activated", Cancelled: "Cancelled" };
const phaseIdx = (p: string) => (PHASE_ORDER.includes(p) ? PHASE_ORDER.indexOf(p) : 99);
const DOC_PREFIX = /^upload:\s*/i;

const isDone = (t: OnboardingTask) => t.status !== "NotStarted";

function TaskRow({ t, busy, onComplete, doc }: { t: OnboardingTask; busy: boolean; onComplete: (t: OnboardingTask) => void; doc?: boolean }) {
  const done = t.status === "Completed";
  const waived = t.status === "Waived";
  const title = doc ? t.title.replace(DOC_PREFIX, "") : t.title;
  return (
    <div className="flex min-h-[64px] items-center gap-3 px-4 py-3">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${done ? "bg-brand-600 text-white" : waived ? "bg-slate-100 text-muted" : "border-2 border-brand-300 text-transparent"}`} aria-hidden="true">
        <Check size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[15px] font-medium ${done || waived ? "text-muted line-through decoration-muted/40" : ""}`}>{title}</p>
        <p className="text-[12px] text-muted">
          {done ? `Done ${fmtDate(t.completedAt)}` : waived ? "Waived by HR" : t.isBlocking ? "Required before you can join" : "Optional"}
        </p>
      </div>
      {!isDone(t) && (
        <Button size="sm" variant="secondary" loading={busy} onClick={() => onComplete(t)} aria-label={`Mark "${title}" as done`} className="min-h-11">
          Mark done
        </Button>
      )}
      {waived && <Badge tone="gray">Waived</Badge>}
    </div>
  );
}

export function OnboardingScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  // 404 = "you do not have an onboarding case" — a normal state for everyone who has already joined.
  const q = useGet(["workplace", "onboarding"], getPath<OnboardingCase>("/onboarding/my"));

  const complete = useMutation({
    mutationFn: (t: OnboardingTask) => apiPost(`/onboarding/tasks/${t.id}/complete`),
    onMutate: (t) => setBusyId(t.id),
    onSuccess: (_d, t) => {
      toast.success(`"${t.title.replace(DOC_PREFIX, "")}" marked as done`);
      void qc.invalidateQueries({ queryKey: ["workplace", "onboarding"] });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.friendly : "Couldn't update the task.");
      void qc.invalidateQueries({ queryKey: ["workplace", "onboarding"] });
    },
    onSettled: () => setBusyId(null),
  });

  const view = useMemo(() => {
    const tasks = q.data?.tasks ?? [];
    const docs = tasks.filter((t) => DOC_PREFIX.test(t.title));
    const rest = tasks.filter((t) => !DOC_PREFIX.test(t.title));
    const phases = [...new Set(rest.map((t) => t.phase))].sort((a, b) => phaseIdx(a) - phaseIdx(b));
    const done = tasks.filter(isDone).length;
    return { tasks, docs, rest, phases, done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
  }, [q.data]);

  const allSet = (
    <Card>
      <EmptyState icon={<PartyPopper size={26} />} title="Nothing to do — you're all set" hint="You have no onboarding tasks. If HR adds any, they'll appear here." />
    </Card>
  );

  return (
    <Screen title="Onboarding tasks" back>
      {q.isLoading ? (
        <>
          <Skeleton className="h-36" />
          <LoadingList rows={4} />
        </>
      ) : isStatus(q.error, 404) ? (
        allSet
      ) : q.isError ? (
        isStatus(q.error, 403) ? (
          <EmptyState title="Not available" hint="Onboarding tasks aren't available for your role." />
        ) : (
          <ErrorState message={errMsg(q.error)} onRetry={() => void q.refetch()} />
        )
      ) : !q.data || view.total === 0 ? (
        allSet
      ) : (
        <>
          <Card>
            <div className="flex items-center gap-4">
              <Donut
                size={112}
                stroke={12}
                segments={[
                  { value: view.done, color: "#6b8f3a" },
                  { value: view.total - view.done, color: "#dde8c2" },
                ]}
              >
                <div>
                  <p className="text-[26px] font-bold leading-none">{view.pct}%</p>
                  <p className="mt-1 text-[11px] text-muted">complete</p>
                </div>
              </Donut>
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold">{view.done} of {view.total} done</p>
                <p className="mt-0.5 text-[13px] text-muted">{view.total - view.done === 0 ? "Every task is finished." : `${view.total - view.done} still to go`}</p>
                <div className="mt-2">
                  <Badge tone={q.data.status === "Activated" ? "green" : q.data.status === "Blocked" || q.data.status === "Cancelled" ? "red" : "blue"}>{CASE_LABEL[q.data.status] ?? q.data.status}</Badge>
                </div>
              </div>
            </div>
          </Card>

          {view.done === view.total && q.data.status !== "Activated" && (
            <Notice tone="green" icon={<CheckCircle2 size={16} />}>
              All tasks are done. HR will confirm your joining shortly.
            </Notice>
          )}

          {view.phases.map((phase) => {
            const items = view.rest.filter((t) => t.phase === phase);
            return (
              <section key={phase} className="space-y-2">
                <SectionTitle action={<span className="text-[12px] text-muted">{items.filter(isDone).length}/{items.length}</span>}>
                  {phase}
                  <span className="ml-2 text-[12px] font-normal text-muted">{PHASE_HINT[phase] ?? ""}</span>
                </SectionTitle>
                <ListCard>
                  {items.map((t) => <TaskRow key={t.id} t={t} busy={busyId === t.id} onComplete={(x) => complete.mutate(x)} />)}
                </ListCard>
              </section>
            );
          })}

          {view.docs.length > 0 && (
            <section className="space-y-2">
              <SectionTitle>Documents requested</SectionTitle>
              <Notice icon={<FileUp size={16} />}>
                <p>
                  Upload these in{" "}
                  <Link to="/documents" className="font-semibold text-brand-800 underline underline-offset-4">
                    My documents
                  </Link>
                  , then mark them done here.
                </p>
              </Notice>
              <ListCard>
                {view.docs.map((t) => <TaskRow key={t.id} t={t} doc busy={busyId === t.id} onComplete={(x) => complete.mutate(x)} />)}
              </ListCard>
            </section>
          )}
        </>
      )}
    </Screen>
  );
}
