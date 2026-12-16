import { useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Apple, Brain, CalendarX2, Check, Dumbbell, HeartPulse, Leaf, MapPin, Users, type LucideIcon } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, fmtDateShort, fmtTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Screen, SectionTitle, Segmented, Skeleton, useToast } from "@/ui/kit";
import { CelebrationsView } from "./CelebrationsView";
import { ClampText, cx, daysFromToday, errMsg, isConflict, QueryError } from "./shared";
import type { EventRsvp, ExperienceEvent, RsvpResponse, WellnessProgram } from "./types";

type Tab = "events" | "wellness" | "celebrations";

export function EventsScreen() {
  const [tab, setTab] = useState<Tab>("events");
  return (
    <Screen title="Events & wellness" back>
      <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: "events", label: "Events" }, { value: "wellness", label: "Wellness" }, { value: "celebrations", label: "Celebrations" }]} />
      {tab === "events" && <EventsView />}
      {tab === "wellness" && <WellnessView />}
      {tab === "celebrations" && <CelebrationsView />}
    </Screen>
  );
}

/* --------------------------------- events --------------------------------- */

const EVENTS_KEY = ["engage", "events"] as const;
const rsvpKey = (id: string) => ["engage", "rsvp", id] as const;

const RSVP_OPTIONS: { value: RsvpResponse; label: string }[] = [
  { value: "Going", label: "Going" },
  { value: "Interested", label: "Interested" },
  { value: "Declined", label: "Can't go" },
];
const RSVP_TOAST: Record<RsvpResponse, string> = {
  Going: "You're going. See you there!",
  Interested: "Marked as interested.",
  Declined: "Got it. You can change this any time.",
};

function countdown(iso: string) {
  const d = daysFromToday(iso);
  return d === 0 ? "Today" : d === 1 ? "Tomorrow" : d > 1 && d <= 14 ? `In ${d} days` : null;
}

function EventsView() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: EVENTS_KEY, queryFn: () => apiGet<ExperienceEvent[]>("/experience/events"), refetchOnMount: "always" });

  const { upcoming, past } = useMemo(() => {
    const cutoff = Date.now() - 3 * 3_600_000; // an event stays "upcoming" for a few hours after it starts
    const all = q.data ?? [];
    return {
      upcoming: all.filter((e) => new Date(e.startAt).getTime() >= cutoff).sort((a, b) => a.startAt.localeCompare(b.startAt)),
      past: all.filter((e) => new Date(e.startAt).getTime() < cutoff).sort((a, b) => b.startAt.localeCompare(a.startAt)).slice(0, 5),
    };
  }, [q.data]);

  const rsvps = useQueries({
    queries: upcoming.map((e) => ({ queryKey: rsvpKey(e.id), queryFn: () => apiGet<EventRsvp | null>(`/experience/events/${e.id}/rsvp/mine`), staleTime: 30_000 })),
  });
  const rsvpOf = (id: string) => rsvps[upcoming.findIndex((e) => e.id === id)];

  /** Optimistic: flips the pill and (on a first-ever response) the "responded" count; rolls both back on failure. */
  const rsvp = useMutation({
    mutationFn: ({ id, response }: { id: string; response: RsvpResponse }) => apiPost<EventRsvp>(`/experience/events/${id}/rsvp`, { response }),
    onMutate: async ({ id, response }) => {
      await Promise.all([qc.cancelQueries({ queryKey: rsvpKey(id) }), qc.cancelQueries({ queryKey: EVENTS_KEY })]);
      const prevRsvp = qc.getQueryData<EventRsvp | null>(rsvpKey(id));
      const prevEvents = qc.getQueryData<ExperienceEvent[]>(EVENTS_KEY);
      const optimistic: EventRsvp = { id: prevRsvp?.id ?? "pending", eventId: id, response };
      qc.setQueryData(rsvpKey(id), optimistic);
      if (!prevRsvp) qc.setQueryData<ExperienceEvent[]>(EVENTS_KEY, (l) => l?.map((e) => (e.id === id ? { ...e, _count: { rsvps: e._count.rsvps + 1 } } : e)));
      return { prevRsvp, prevEvents };
    },
    onSuccess: (res, { id, response }) => {
      qc.setQueryData(rsvpKey(id), res);
      toast.success(RSVP_TOAST[response]);
    },
    onError: (e, { id }, ctx) => {
      if (ctx) {
        qc.setQueryData(rsvpKey(id), ctx.prevRsvp ?? null);
        qc.setQueryData(EVENTS_KEY, ctx.prevEvents);
      }
      toast.error(errMsg(e));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: EVENTS_KEY }),
  });

  if (q.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
      </div>
    );
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} what="Events" />;
  if (!upcoming.length && !past.length) return <EmptyState icon={<CalendarX2 size={26} />} title="No events on the calendar" hint="Offsites, town halls and team socials will show up here as soon as they're announced." />;

  return (
    <div className="space-y-3">
      {upcoming.length === 0 ? (
        <EmptyState icon={<CalendarX2 size={26} />} title="Nothing coming up" hint="No upcoming events right now. Check back soon." />
      ) : (
        upcoming.map((e) => {
          const r = rsvpOf(e.id);
          return <EventCard key={e.id} event={e} mine={r?.data?.response ?? null} loadingMine={!r || r.isLoading} busy={rsvp.isPending && rsvp.variables?.id === e.id} onRsvp={(response) => rsvp.mutate({ id: e.id, response })} />;
        })
      )}
      {past.length > 0 && (
        <>
          <SectionTitle>Past events</SectionTitle>
          {past.map((e) => (
            <EventCard key={e.id} event={e} past />
          ))}
        </>
      )}
    </div>
  );
}

function EventCard({ event, past, mine, loadingMine, busy, onRsvp }: { event: ExperienceEvent; past?: boolean; mine?: RsvpResponse | null; loadingMine?: boolean; busy?: boolean; onRsvp?: (r: RsvpResponse) => void }) {
  const when = countdown(event.startAt);
  const responded = event._count.rsvps;
  return (
    <Card className={past ? "opacity-75" : undefined}>
      <article>
        <div className="flex gap-3.5">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-brand-300 to-brand-600 text-white" aria-hidden>
            <div className="text-center leading-none">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-white/85">{fmtDate(event.startAt, { month: "short" })}</div>
              <div className="mt-0.5 text-[26px] font-extrabold">{fmtDate(event.startAt, { day: "numeric" })}</div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[16px] font-semibold leading-tight">{event.title}</h3>
              {when && !past && <Badge tone={when === "Today" ? "amber" : "green"}>{when}</Badge>}
            </div>
            <p className="mt-1 text-[13px] text-ink/80">
              {fmtDate(event.startAt, { weekday: "short", day: "numeric", month: "short" })} · {fmtTime(event.startAt)}
            </p>
            {event.location && (
              <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
                <MapPin size={13} className="shrink-0" />
                <span className="truncate">{event.location}</span>
              </p>
            )}
          </div>
        </div>
        {event.description && <ClampText text={event.description} lines={3} className="mt-2.5 text-[14px] leading-snug text-ink/80" />}
        <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted">
          <Users size={13} /> {responded === 0 ? "Be the first to respond" : `${responded} ${responded === 1 ? "person has" : "people have"} responded`}
        </p>
        {!past && onRsvp && (
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label={`RSVP to ${event.title}`}>
            {RSVP_OPTIONS.map((o) => {
              const on = mine === o.value;
              return (
                <button
                  key={o.value}
                  role="radio"
                  aria-checked={on}
                  disabled={loadingMine || busy}
                  onClick={() => !on && onRsvp(o.value)}
                  className={cx(
                    "flex h-11 flex-1 items-center justify-center gap-1 rounded-full border text-[13px] font-semibold transition active:scale-[0.97] disabled:opacity-60",
                    on ? (o.value === "Going" ? "border-brand-600 bg-brand-600 text-white" : o.value === "Interested" ? "border-[#e0b565] bg-[#fcebc8] text-[#7a4f0a]" : "border-ink/25 bg-ink/10 text-ink") : "border-line bg-white/80 text-ink/75",
                  )}
                >
                  {on && <Check size={14} />}
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
      </article>
    </Card>
  );
}

/* --------------------------------- wellness --------------------------------- */

const WELLNESS_KEY = ["engage", "wellness"] as const;
const WELLNESS_META: Record<string, { icon: LucideIcon; label: string }> = {
  Fitness: { icon: Dumbbell, label: "Fitness" },
  MentalHealth: { icon: Brain, label: "Mental health" },
  Nutrition: { icon: Apple, label: "Nutrition" },
};

function WellnessView() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: WELLNESS_KEY, queryFn: () => apiGet<WellnessProgram[]>("/experience/wellness-programs"), refetchOnMount: "always" });

  const enroll = useMutation({
    mutationFn: (id: string) => apiPost(`/experience/wellness-programs/${id}/enroll`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: WELLNESS_KEY });
      const prev = qc.getQueryData<WellnessProgram[]>(WELLNESS_KEY);
      qc.setQueryData<WellnessProgram[]>(WELLNESS_KEY, (l) => l?.map((p) => (p.id === id ? { ...p, isEnrolled: true, _count: { enrollments: p._count.enrollments + 1 } } : p)));
      return { prev };
    },
    onSuccess: () => toast.success("You're enrolled. Enjoy the programme!"),
    onError: (e, _id, ctx) => {
      if (isConflict(e)) return; // already enrolled elsewhere — the optimistic state is right
      if (ctx?.prev) qc.setQueryData(WELLNESS_KEY, ctx.prev);
      toast.error(errMsg(e));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: WELLNESS_KEY }),
  });

  if (q.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} what="Wellness programmes" />;
  if (!q.data?.length) return <EmptyState icon={<HeartPulse size={26} />} title="No wellness programmes yet" hint="Fitness challenges, mindfulness sessions and more will appear here when HR launches them." />;

  const list = [...q.data].sort((a, b) => Number(b.isEnrolled) - Number(a.isEnrolled));
  return (
    <div className="space-y-3">
      {list.map((p) => {
        const meta = WELLNESS_META[p.category] ?? { icon: Leaf, label: p.category === "Other" ? "Wellbeing" : p.category };
        const Icon = meta.icon;
        const ended = !!p.endDate && daysFromToday(p.endDate) < 0;
        const startsIn = daysFromToday(p.startDate);
        const busy = enroll.isPending && enroll.variables === p.id;
        return (
          <Card key={p.id}>
            <article>
              <div className="flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">
                  <Icon size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[16px] font-semibold leading-tight">{p.title}</h3>
                    {ended ? <Badge>Ended</Badge> : p.isEnrolled ? <Badge tone="green">Enrolled</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {meta.label} · {fmtDateShort(p.startDate)}
                    {p.endDate ? ` – ${fmtDateShort(p.endDate)}` : " onwards"}
                  </p>
                </div>
              </div>
              {p.description && <ClampText text={p.description} lines={3} className="mt-2.5 text-[14px] leading-snug text-ink/80" />}
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="flex items-center gap-1.5 text-[12px] text-muted">
                  <Users size={13} /> {p._count.enrollments} enrolled{startsIn > 0 && !ended ? ` · starts in ${startsIn} ${startsIn === 1 ? "day" : "days"}` : ""}
                </p>
                {!ended &&
                  (p.isEnrolled ? (
                    <span className="inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-brand-700">
                      <Check size={16} /> You're in
                    </span>
                  ) : (
                    <Button size="sm" className="!h-11 min-w-28 !rounded-full" loading={busy} onClick={() => enroll.mutate(p.id)} aria-label={`Enroll in ${p.title}`}>
                      Enroll
                    </Button>
                  ))}
              </div>
            </article>
          </Card>
        );
      })}
    </div>
  );
}
