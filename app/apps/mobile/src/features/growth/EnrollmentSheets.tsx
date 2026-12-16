import { useState } from "react";
import { CalendarClock, CheckCircle2, Clock, Lock, PlayCircle, ShieldAlert } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Notice, Sheet } from "@/ui/kit";
import { fmtHours, hasQuiz, isActive, LEARN_KEY, scorePct, useCourses } from "./learning-data";
import { QuizSheet } from "./QuizSheet";
import { ConfirmButton, cx, daysFromToday, ErrorNotice, StatusPill, useAction } from "./shared";
import type { Course, Enrollment } from "./types";

export function dueInfo(e: Enrollment): { text: string; tone: "gray" | "amber" | "red" } | null {
  if (!e.dueDate || !isActive(e)) return null;
  const d = daysFromToday(e.dueDate);
  const date = fmtDate(e.dueDate, { day: "numeric", month: "short" });
  if (e.status === "Overdue" || (d !== null && d < 0)) return { text: `Overdue · ${date}`, tone: "red" };
  if (d !== null && d <= 7) return { text: d === 0 ? "Due today" : `Due in ${d}d`, tone: "amber" };
  return { text: `Due ${date}`, tone: "gray" };
}

/** Enrolled → (Pass quiz) → Completed. Honest progress: the API has no percentage, so we show the real stages. */
export function Journey({ e }: { e: Enrollment }) {
  const quiz = hasQuiz(e);
  const steps = quiz ? ["Enrolled", "Pass quiz", "Completed"] : ["Enrolled", "Completed"];
  const done = e.status === "Completed";
  const current = done ? steps.length : 1; // index of the step currently being worked on
  return (
    <ol className="flex gap-1.5" aria-label="Course progress">
      {steps.map((s, i) => {
        const filled = done || i < current;
        const now = !done && i === current;
        return (
          <li key={s} className="flex-1 space-y-1">
            <div className={cx("h-2 rounded-full", filled ? "bg-gradient-to-r from-brand-300 to-brand-600" : now ? "bg-brand-200" : "bg-brand-100/80")} />
            <p className={cx("text-[11px]", filled || now ? "font-semibold text-ink/80" : "text-muted")}>{s}</p>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------ enrollment ------------------------------ */

function EnrollmentBody({ e, onClose, onQuiz }: { e: Enrollment; onClose: () => void; onQuiz: () => void }) {
  const courses = useCourses();
  const description = courses.data?.find((c) => c.id === e.courseId)?.description;
  const due = dueInfo(e);
  const active = isActive(e);
  const quiz = hasQuiz(e);
  const pct = scorePct(e);

  const complete = useAction(() => apiPost(`/learning/enrollments/${e.id}/complete`), { invalidate: [LEARN_KEY], success: "Course completed — nice work!", onDone: onClose });
  const withdraw = useAction(() => apiPost(`/learning/enrollments/${e.id}/withdraw`), { invalidate: [LEARN_KEY], success: "You've withdrawn from the course", onDone: onClose });

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={e.status} />
          {e.course.isMandatory && <Badge tone="red">Mandatory</Badge>}
          <Badge tone="gray">{fmtHours(e.course.durationHours)}</Badge>
          {due && <Badge tone={due.tone}>{due.text}</Badge>}
        </div>
        <h3 className="text-[19px] font-semibold leading-snug">{e.course.title}</h3>
        {description && <p className="text-[14px] leading-relaxed text-ink/80">{description}</p>}
        {e.course.skillTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {e.course.skillTags.map((t) => (
              <Badge key={t} tone="green">
                {t}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white/70 p-4">
        <Journey e={e} />
      </div>

      {quiz && (
        <div className="space-y-1.5 rounded-2xl bg-brand-50/90 p-3.5 text-[14px]">
          <p className="font-semibold">Assessment</p>
          <p className="text-ink/80">Pass mark {e.course.passingScore}%.</p>
          {pct !== null && (
            <p className={e.assessmentPassed ? "font-medium text-brand-800" : "font-medium text-[#8a5a0b]"}>
              Last attempt: {e.assessmentScore}/{e.assessmentMaxScore} ({pct}%) — {e.assessmentPassed ? "passed" : "not passed"}
            </p>
          )}
        </div>
      )}

      {e.status === "Completed" && (
        <Notice tone="green" icon={<CheckCircle2 size={16} />}>
          Completed{e.completedAt ? ` on ${fmtDate(e.completedAt)}` : ""}.
        </Notice>
      )}
      {e.status === "Withdrawn" && <Notice icon={<Lock size={16} />}>You withdrew from this course. Contact HR if you'd like to re-enrol.</Notice>}
      {e.status === "Overdue" && (
        <Notice tone="red" icon={<ShieldAlert size={16} />}>
          This mandatory training is overdue. Please complete it as soon as you can.
        </Notice>
      )}

      {active && quiz && (
        <Button block onClick={onQuiz}>
          <PlayCircle size={20} />
          {e.assessmentPassed === false ? "Retake quiz" : "Take quiz"}
        </Button>
      )}
      {active && !quiz && (
        <ConfirmButton variant="primary" label="Mark as complete" message="Mark this course as completed?" confirmLabel="Complete" pending={complete.isPending} onConfirm={() => complete.mutate(undefined)} />
      )}
      <ErrorNotice error={complete.error ?? withdraw.error} />
      {e.status === "Enrolled" && !e.course.isMandatory && (
        <ConfirmButton label="Withdraw from course" message="Withdraw from this course? You won't be able to re-enrol on your own." confirmLabel="Withdraw" danger pending={withdraw.isPending} onConfirm={() => withdraw.mutate(undefined)} />
      )}
    </>
  );
}

export function EnrollmentSheet({ enrollment, onClose }: { enrollment: Enrollment | null; onClose: () => void }) {
  const [quizId, setQuizId] = useState<string | null>(null);
  return (
    <>
      <Sheet open={!!enrollment} onClose={onClose} title="My course">
        {enrollment && <EnrollmentBody key={enrollment.id + enrollment.status} e={enrollment} onClose={onClose} onQuiz={() => setQuizId(enrollment.id)} />}
      </Sheet>
      <QuizSheet enrollment={enrollment && quizId === enrollment.id ? enrollment : null} onClose={() => setQuizId(null)} />
    </>
  );
}

/* --------------------------------- course -------------------------------- */

export function CourseSheet({ course, enrollment, onClose, onOpenEnrollment }: { course: Course | null; enrollment: Enrollment | undefined; onClose: () => void; onOpenEnrollment: (id: string) => void }) {
  const enroll = useAction((id: string) => apiPost(`/learning/enrollments`, { courseId: id }), {
    invalidate: [LEARN_KEY],
    success: "Enrolled — happy learning!",
    inline: true,
    onDone: (r) => {
      onClose();
      onOpenEnrollment((r as Enrollment).id);
    },
  });
  return (
    <Sheet open={!!course} onClose={onClose} title="Course">
      {course && (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {course.isMandatory && <Badge tone="red">Mandatory</Badge>}
              <Badge tone="gray">
                <Clock size={13} className="mr-1" />
                {fmtHours(course.durationHours)}
              </Badge>
              {course.passingScore !== null && <Badge tone="blue">Quiz · pass {course.passingScore}%</Badge>}
              {course.recurrenceMonths && (
                <Badge tone="amber">
                  <CalendarClock size={13} className="mr-1" />
                  Every {course.recurrenceMonths} mo
                </Badge>
              )}
            </div>
            <h3 className="text-[19px] font-semibold leading-snug">{course.title}</h3>
            <p className="text-[14px] leading-relaxed text-ink/80">{course.description ?? "No description provided."}</p>
            {course.skillTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {course.skillTags.map((t) => (
                  <Badge key={t} tone="green">
                    {t}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <ErrorNotice error={enroll.error} />
          {!enrollment ? (
            <Button block loading={enroll.isPending} onClick={() => enroll.mutate(course.id)}>
              Enrol now
            </Button>
          ) : enrollment.status === "Withdrawn" ? (
            <Notice icon={<Lock size={16} />}>You withdrew from this course earlier. Contact HR to re-enrol.</Notice>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <StatusPill status={enrollment.status} />
                <span className="text-[13px] text-muted">You're already enrolled</span>
              </div>
              <Button
                block
                variant="secondary"
                onClick={() => {
                  onClose();
                  onOpenEnrollment(enrollment.id);
                }}
              >
                Open in My learning
              </Button>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
