import { useMemo, useState } from "react";
import { BookOpen, GraduationCap, Search, Sparkles, Users } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Input, ListCard, Notice, SectionTitle } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { CourseSheet, dueInfo, EnrollmentSheet, Journey } from "./EnrollmentSheets";
import { fmtHours, isActive, LEARN_KEY, useCourses, useEnrollments, useSkills, useTeamEnrollments } from "./learning-data";
import { QueryView, StatusPill, useAction } from "./shared";
import type { Course, Enrollment } from "./types";

/* ------------------------------ my learning ------------------------------ */

function EnrollmentCard({ e, onOpen }: { e: Enrollment; onOpen: () => void }) {
  const due = dueInfo(e);
  return (
    <Card onClick={onOpen}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-snug">{e.course.title}</h3>
          <p className="mt-0.5 text-[12px] text-muted">{fmtHours(e.course.durationHours)}</p>
        </div>
        <StatusPill status={e.status} />
      </div>
      <div className="mt-3">
        <Journey e={e} />
      </div>
      {(e.course.isMandatory || due) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {e.course.isMandatory && <Badge tone="red">Mandatory</Badge>}
          {due && <Badge tone={due.tone}>{due.text}</Badge>}
        </div>
      )}
    </Card>
  );
}

function SkillsCard({ onOpenCourse }: { onOpenCourse: (id: string) => void }) {
  const q = useSkills();
  return (
    <QueryView q={q} rows={1} rowClass="h-32" forbiddenHint="Skill insights aren't available for your account.">
      {(s) => {
        const empty = s.developedSkillTags.length === 0 && s.recommendedCourses.length === 0 && s.skillGaps.length === 0;
        return (
          <Card>
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={18} className="text-brand-600" />
              <h3 className="text-[15px] font-semibold">Skills</h3>
            </div>
            {empty ? (
              <p className="text-[13px] text-muted">Complete courses to build skills — they'll show up here along with suggestions for what to learn next.</p>
            ) : (
              <div className="space-y-3.5">
                {s.developedSkillTags.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[12px] font-medium text-muted">Skills you've developed</p>
                    <div className="flex flex-wrap gap-1.5">
                      {s.developedSkillTags.map((t) => (
                        <Badge key={t} tone="green">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {s.skillGaps.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[12px] font-medium text-muted">Closing the gap</p>
                    {s.skillGaps.map((g) => (
                      <div key={g.skillName} className="rounded-xl bg-brand-50/90 px-3 py-2.5">
                        <p className="text-[14px] font-semibold">{g.skillName}</p>
                        <p className="text-[12px] text-muted">
                          {g.currentLevel} → {g.targetLevel}
                        </p>
                        {g.coursesToClose.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {g.coursesToClose.map((c) => (
                              <button key={c.id} onClick={() => onOpenCourse(c.id)} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-brand-800 ring-1 ring-brand-200 active:bg-brand-100">
                                {c.title}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {s.recommendedCourses.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[12px] font-medium text-muted">Recommended for you</p>
                    <div className="flex flex-wrap gap-1.5">
                      {s.recommendedCourses.map((c) => (
                        <button key={c.id} onClick={() => onOpenCourse(c.id)} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-brand-800 ring-1 ring-brand-200 active:bg-brand-100">
                          {c.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      }}
    </QueryView>
  );
}

function TeamTraining() {
  const q = useTeamEnrollments(true);
  const [all, setAll] = useState(false);
  return (
    <>
      <SectionTitle>Team mandatory training</SectionTitle>
      <QueryView q={q} rows={1} rowClass="h-28" forbiddenHint="Team training is available to managers.">
        {(list) => {
          const rows = [...list].sort((a, b) => Number(b.status === "Overdue") - Number(a.status === "Overdue") || Number(a.status === "Completed") - Number(b.status === "Completed"));
          const shown = all ? rows : rows.slice(0, 6);
          return rows.length === 0 ? (
            <Card>
              <EmptyState icon={<Users size={26} />} title="Nothing assigned" hint="Mandatory courses assigned to your direct reports will be tracked here." />
            </Card>
          ) : (
            <>
              <ListCard>
                {shown.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={t.employee.legalName} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium">{t.employee.legalName}</p>
                      <p className="truncate text-[12px] text-muted">
                        {t.course.title}
                        {t.dueDate && t.status !== "Completed" ? ` · due ${fmtDate(t.dueDate, { day: "numeric", month: "short" })}` : ""}
                      </p>
                    </div>
                    <StatusPill status={t.status} />
                  </div>
                ))}
              </ListCard>
              {rows.length > 6 && (
                <Button block variant="ghost" onClick={() => setAll((v) => !v)}>
                  {all ? "Show fewer" : `Show all ${rows.length}`}
                </Button>
              )}
            </>
          );
        }}
      </QueryView>
    </>
  );
}

export function MyLearningPanel({ isManager, openId, onOpen, onOpenCourse, onBrowse }: { isManager: boolean; openId: string | null; onOpen: (id: string | null) => void; onOpenCourse: (id: string) => void; onBrowse: () => void }) {
  const q = useEnrollments();
  return (
    <>
      <QueryView q={q} rows={3} rowClass="h-32">
        {(all) => {
          const active = all.filter(isActive).sort((a, b) => Number(b.status === "Overdue") - Number(a.status === "Overdue") || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
          const done = all.filter((e) => e.status === "Completed").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
          const countable = all.filter((e) => e.status !== "Withdrawn");
          const pct = countable.length ? Math.round((done.length / countable.length) * 100) : 0;
          const hours = done.reduce((n, e) => n + e.course.durationHours, 0);
          const overdue = active.filter((e) => e.status === "Overdue").length;
          const selected = all.find((e) => e.id === openId) ?? null;
          return (
            <>
              {countable.length > 0 && (
                <Card>
                  <div className="flex items-center gap-4">
                    <Donut size={112} stroke={12} segments={pct > 0 ? [{ value: pct, color: "#6b8f3a" }, { value: 100 - pct, color: "transparent" }] : []}>
                      <div>
                        <p className="text-[26px] font-bold leading-none tracking-tight">{done.length}</p>
                        <p className="mt-1 text-[11px] text-muted">of {countable.length} done</p>
                      </div>
                    </Donut>
                    <div className="min-w-0 flex-1 space-y-2.5 text-[14px]">
                      <div className="flex justify-between">
                        <span className="text-ink/75">In progress</span>
                        <span className="font-semibold">{active.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/75">Completed</span>
                        <span className="font-semibold">{done.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/75">Hours learned</span>
                        <span className="font-semibold">{hours}h</span>
                      </div>
                    </div>
                  </div>
                </Card>
              )}
              {overdue > 0 && (
                <Notice tone="red">
                  {overdue} mandatory {overdue === 1 ? "course is" : "courses are"} overdue.
                </Notice>
              )}

              {all.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<GraduationCap size={26} />}
                    title="You're not enrolled in anything yet"
                    hint="Browse the catalog to pick your first course."
                    action={
                      <Button size="sm" variant="secondary" onClick={onBrowse}>
                        Browse catalog
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <>
                  {active.length > 0 && <SectionTitle>In progress</SectionTitle>}
                  {active.map((e) => (
                    <EnrollmentCard key={e.id} e={e} onOpen={() => onOpen(e.id)} />
                  ))}
                  {done.length > 0 && <SectionTitle>Completed</SectionTitle>}
                  {done.map((e) => (
                    <EnrollmentCard key={e.id} e={e} onOpen={() => onOpen(e.id)} />
                  ))}
                </>
              )}
              <EnrollmentSheet enrollment={selected} onClose={() => onOpen(null)} />
            </>
          );
        }}
      </QueryView>

      <SkillsCard onOpenCourse={onOpenCourse} />
      {isManager && <TeamTraining />}
    </>
  );
}

/* --------------------------------- catalog -------------------------------- */

function CourseCard({ c, enrollment, onOpen }: { c: Course; enrollment: Enrollment | undefined; onOpen: () => void }) {
  const enroll = useAction((id: string) => apiPost("/learning/enrollments", { courseId: id }), { invalidate: [LEARN_KEY], success: `Enrolled in ${c.title}` });
  return (
    <Card>
      <button onClick={onOpen} className="block w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{c.title}</h3>
          {enrollment && <StatusPill status={enrollment.status} />}
        </div>
        {c.description && <p className="mt-1 line-clamp-2 text-[13px] text-ink/75">{c.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge tone="gray">{fmtHours(c.durationHours)}</Badge>
          {c.isMandatory && <Badge tone="red">Mandatory</Badge>}
          {c.passingScore !== null && <Badge tone="blue">Quiz</Badge>}
          {c.skillTags.slice(0, 2).map((t) => (
            <Badge key={t} tone="green">
              {t}
            </Badge>
          ))}
        </div>
      </button>
      {!enrollment && (
        <Button size="sm" className="mt-3 h-11 w-full" loading={enroll.isPending} onClick={() => enroll.mutate(c.id)}>
          Enrol
        </Button>
      )}
    </Card>
  );
}

export function CatalogPanel({ openId, onOpen, onOpenEnrollment }: { openId: string | null; onOpen: (id: string | null) => void; onOpenEnrollment: (id: string) => void }) {
  const courses = useCourses();
  const enrollments = useEnrollments();
  const [search, setSearch] = useState("");
  const byCourse = useMemo(() => new Map((enrollments.data ?? []).map((e) => [e.courseId, e])), [enrollments.data]);

  return (
    <>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search courses or skills" aria-label="Search courses" className="pl-10" />
      </div>
      <QueryView q={courses} rows={3} rowClass="h-36">
        {(list) => {
          const term = search.trim().toLowerCase();
          const filtered = list.filter((c) => !term || c.title.toLowerCase().includes(term) || c.skillTags.some((t) => t.toLowerCase().includes(term)) || (c.description ?? "").toLowerCase().includes(term));
          const sorted = [...filtered].sort((a, b) => Number(byCourse.has(a.id)) - Number(byCourse.has(b.id)) || Number(b.isMandatory) - Number(a.isMandatory) || a.title.localeCompare(b.title));
          const selected = list.find((c) => c.id === openId) ?? null;
          return (
            <>
              {sorted.length === 0 ? (
                <Card>
                  <EmptyState icon={<BookOpen size={26} />} title={term ? "No courses match" : "No courses yet"} hint={term ? "Try a different search term." : "Published courses will appear here."} />
                </Card>
              ) : (
                sorted.map((c) => <CourseCard key={c.id} c={c} enrollment={byCourse.get(c.id)} onOpen={() => onOpen(c.id)} />)
              )}
              <CourseSheet course={selected} enrollment={selected ? byCourse.get(selected.id) : undefined} onClose={() => onOpen(null)} onOpenEnrollment={onOpenEnrollment} />
            </>
          );
        }}
      </QueryView>
    </>
  );
}
