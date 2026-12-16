import { useEffect, useMemo, useState } from "react";
import { Award, Check, Map, Plus, ShieldCheck } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, SectionTitle, Sheet } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { certState, fmtHours, LEARN_KEY, useCertCatalog, useEnrollments, useMyCerts, useMyPaths, usePathCatalog } from "./learning-data";
import { cx, DateInput, ErrorNotice, IconTile, ProgressBar, QueryView, SelectInput, useAction } from "./shared";
import type { CertRecord, LearningPath, PathProgress } from "./types";

/* ----------------------------- certifications ----------------------------- */

function RecordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const catalog = useCertCatalog(open);
  const [catalogId, setCatalogId] = useState("");
  const [number, setNumber] = useState("");
  const [issued, setIssued] = useState(todayIst());
  const [touched, setTouched] = useState(false);

  const create = useAction((v: Record<string, unknown>) => apiPost("/learning/certifications/records", v), { invalidate: [LEARN_KEY], success: "Certification recorded", inline: true, onDone: onClose });

  useEffect(() => {
    if (!open) return;
    setCatalogId("");
    setNumber("");
    setIssued(todayIst());
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const entries = (catalog.data ?? []).filter((c) => c.isActive);
  const picked = entries.find((c) => c.id === catalogId);
  const errs = { cert: catalogId ? undefined : "Choose a certification.", date: !issued ? "Enter the issue date." : issued > todayIst() ? "The issue date can't be in the future." : undefined };

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="Record a certification">
      <Field label="Certification" error={touched ? errs.cert : undefined}>
        <SelectInput value={catalogId} onChange={(e) => setCatalogId(e.target.value)}>
          <option value="">{catalog.isLoading ? "Loading…" : "Select a certification"}</option>
          {entries.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.issuer ? ` — ${c.issuer}` : ""}
            </option>
          ))}
        </SelectInput>
      </Field>
      {catalog.isError && <Notice tone="red">Couldn't load the certification list. Close and try again.</Notice>}
      {!catalog.isLoading && !catalog.isError && entries.length === 0 && <Notice>No certifications have been set up yet. Ask HR to add the ones you hold.</Notice>}
      {picked?.validityMonths && <p className="-mt-2 text-xs text-muted">Valid for {picked.validityMonths} months from the issue date.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Issue date" error={touched ? errs.date : undefined}>
          <DateInput value={issued} max={todayIst()} onChange={(e) => setIssued(e.target.value)} />
        </Field>
        <Field label="Certificate no.">
          <Input value={number} maxLength={60} onChange={(e) => setNumber(e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <Notice icon={<ShieldCheck size={16} />}>HR can verify your record after you add it.</Notice>
      <ErrorNotice error={create.error} />
      <Button
        block
        loading={create.isPending}
        onClick={() => {
          setTouched(true);
          if (errs.cert || errs.date) return;
          create.mutate({ certificationCatalogId: catalogId, issueDate: issued, ...(number.trim() ? { certificateNumber: number.trim() } : {}) });
        }}
      >
        Save certification
      </Button>
    </Sheet>
  );
}

function CertCard({ r }: { r: CertRecord }) {
  const st = certState(r);
  return (
    <Card>
      <div className="flex items-start gap-3">
        <IconTile tone={st.tone === "green" ? "green" : st.tone === "amber" ? "amber" : "gray"}>
          <Award size={22} />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-snug">{r.certification.name}</h3>
          <p className="text-[12px] text-muted">{[r.certification.issuer, r.certificateNumber].filter(Boolean).join(" · ") || r.certification.code}</p>
        </div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="mt-3 flex items-center justify-between text-[12px] text-muted">
        <span>Issued {fmtDate(r.issueDate)}</span>
        <span>{r.expiryDate ? `Expires ${fmtDate(r.expiryDate)}` : "No expiry"}</span>
      </div>
      {r.verifiedAt && (
        <p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-brand-800">
          <ShieldCheck size={14} /> Verified {fmtDate(r.verifiedAt, { day: "numeric", month: "short" })}
        </p>
      )}
      {r.revokedReason && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-700">Revoked: {r.revokedReason}</p>}
    </Card>
  );
}

export function CertsPanel() {
  const mine = useMyCerts();
  const catalog = useCertCatalog();
  const [recording, setRecording] = useState(false);

  // Mandatory certifications the employee doesn't hold a valid record for.
  const missing = useMemo(() => {
    const held = new Set((mine.data ?? []).filter((r) => certState(r).tone !== "red").map((r) => r.certification.id));
    return (catalog.data ?? []).filter((c) => c.isActive && c.isMandatory && !held.has(c.id));
  }, [mine.data, catalog.data]);

  return (
    <>
      <Button block onClick={() => setRecording(true)}>
        <Plus size={20} />
        Record a certification
      </Button>
      {missing.length > 0 && mine.data && (
        <Notice tone="amber">
          Required for you: <b>{missing.map((m) => m.name).join(", ")}</b>
        </Notice>
      )}
      <SectionTitle>My certifications</SectionTitle>
      <QueryView q={mine} rows={2} rowClass="h-28">
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState icon={<Award size={26} />} title="No certifications recorded" hint="Add the certifications you hold so renewals can be tracked and reminders sent." />
            </Card>
          ) : (
            [...list].sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999")).map((r) => <CertCard key={r.id} r={r} />)
          )
        }
      </QueryView>
      <RecordSheet open={recording} onClose={() => setRecording(false)} />
    </>
  );
}

/* --------------------------------- paths --------------------------------- */

function PathSheet({ path, completed, enrolled, onClose }: { path: LearningPath | null; completed: Set<string>; enrolled: boolean; onClose: () => void }) {
  const enroll = useAction((id: string) => apiPost(`/learning/paths/${id}/enroll`), { invalidate: [LEARN_KEY], success: "Path started — its courses are now in My learning", inline: true, onDone: onClose });
  const ordered = path ? [...path.courses].sort((a, b) => a.sequenceOrder - b.sequenceOrder) : [];
  const hours = ordered.reduce((n, c) => n + c.course.durationHours, 0);
  return (
    <Sheet open={!!path} onClose={onClose} title="Learning path">
      {path && (
        <>
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-2">
              <Badge tone="gray">{ordered.length} courses</Badge>
              <Badge tone="gray">{fmtHours(hours)}</Badge>
            </div>
            <h3 className="text-[19px] font-semibold leading-snug">{path.title}</h3>
            {path.description && <p className="text-[14px] leading-relaxed text-ink/80">{path.description}</p>}
          </div>
          <ol className="space-y-2">
            {ordered.map((c, i) => {
              const done = completed.has(c.course.id);
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white/70 p-3">
                  <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold", done ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-800")}>{done ? <Check size={16} /> : i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cx("text-[14px] font-medium leading-snug", done && "text-muted line-through")}>{c.course.title}</p>
                    <p className="text-[12px] text-muted">{fmtHours(c.course.durationHours)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <ErrorNotice error={enroll.error} />
          {enrolled ? <Notice tone="green">You're on this path. Open My learning to continue its courses.</Notice> : (
            <Button block loading={enroll.isPending} onClick={() => enroll.mutate(path.id)}>
              Start this path
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}

function PathCard({ p, onOpen }: { p: PathProgress; onOpen: () => void }) {
  const pct = p.totalCourses ? Math.round((p.completedCourses / p.totalCourses) * 100) : 0;
  return (
    <Card onClick={onOpen}>
      <div className="flex items-center gap-4">
        <Donut size={72} stroke={9} segments={pct > 0 ? [{ value: pct, color: "#6b8f3a" }, { value: 100 - pct, color: "transparent" }] : []}>
          <span className="text-[15px] font-bold">{pct}%</span>
        </Donut>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-snug">{p.path.title}</h3>
          <p className="mt-0.5 text-[12px] text-muted">
            {p.completedCourses} of {p.totalCourses} courses
          </p>
          <div className="mt-2">
            <ProgressBar value={pct} height="h-2" label={`${p.path.title} progress`} />
          </div>
        </div>
      </div>
      {p.isComplete && <p className="mt-3 rounded-xl bg-brand-100/80 px-3 py-2 text-[13px] font-semibold text-brand-800">Path complete — well done!</p>}
    </Card>
  );
}

export function PathsPanel() {
  const mine = useMyPaths();
  const catalog = usePathCatalog();
  const enrollments = useEnrollments();
  const [openId, setOpenId] = useState<string | null>(null);

  const completedCourseIds = useMemo(() => new Set((enrollments.data ?? []).filter((e) => e.status === "Completed").map((e) => e.courseId)), [enrollments.data]);
  const myIds = new Set((mine.data ?? []).map((p) => p.path.id));
  const available = (catalog.data ?? []).filter((p) => !myIds.has(p.id));
  const openPath = [...(mine.data ?? []).map((m) => m.path), ...(catalog.data ?? [])].find((p) => p.id === openId) ?? null;

  return (
    <>
      <SectionTitle>My paths</SectionTitle>
      <QueryView q={mine} rows={1} rowClass="h-28">
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState icon={<Map size={26} />} title="You haven't started a path" hint="Learning paths bundle courses into a guided sequence. Pick one below." />
            </Card>
          ) : (
            list.map((p) => <PathCard key={p.path.id} p={p} onOpen={() => setOpenId(p.path.id)} />)
          )
        }
      </QueryView>

      <SectionTitle>Available paths</SectionTitle>
      <QueryView q={catalog} rows={2} rowClass="h-28">
        {() =>
          available.length === 0 ? (
            <Card>
              <p className="text-center text-[13px] text-muted">{(catalog.data ?? []).length === 0 ? "No learning paths have been published yet." : "You're on every available path."}</p>
            </Card>
          ) : (
            available.map((p) => (
              <Card key={p.id} onClick={() => setOpenId(p.id)}>
                <div className="flex items-center gap-3">
                  <IconTile>
                    <Map size={22} />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold leading-snug">{p.title}</h3>
                    <p className="text-[12px] text-muted">
                      {p.courses.length} courses · {fmtHours(p.courses.reduce((n, c) => n + c.course.durationHours, 0))}
                    </p>
                  </div>
                  <Badge tone="green">View</Badge>
                </div>
              </Card>
            ))
          )
        }
      </QueryView>
      <PathSheet path={openPath} completed={completedCourseIds} enrolled={openId ? myIds.has(openId) : false} onClose={() => setOpenId(null)} />
    </>
  );
}
