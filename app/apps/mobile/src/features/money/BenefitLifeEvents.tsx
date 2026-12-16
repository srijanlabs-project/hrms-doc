import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Baby, CalendarHeart, Heart, Plus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { todayIst } from "@/lib/format";
import { DateInput, SelectInput } from "@/features/leave/fields";
import { Badge, Button, EmptyState, Field, ListCard, ListRow, LoadingList, Notice, Sheet, useToast } from "@/ui/kit";
import { errText, fmtDay, LoadError } from "./shared";

interface LifeEvent { id: string; eventType: "Marriage" | "Childbirth" | "Adoption" | string; eventDate: string; windowClosesAt: string; createdAt: string }

const TYPES = [
  { value: "Marriage", label: "Marriage", icon: <Heart size={18} /> },
  { value: "Childbirth", label: "Childbirth", icon: <Baby size={18} /> },
  { value: "Adoption", label: "Adoption", icon: <CalendarHeart size={18} /> },
];

export function LifeEventsTab({ onGoToPlans }: { onGoToPlans: () => void }) {
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ["benefits", "life-events"], queryFn: () => apiGet<LifeEvent[]>("/benefits/life-events/my"), refetchOnMount: "always" });
  const events = [...(q.data ?? [])].sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  const today = todayIst();

  if (q.isLoading) return <LoadingList rows={3} />;
  if (q.isError) return <LoadError error={q.error} onRetry={() => void q.refetch()} />;

  return (
    <>
      <Notice>A big life change — marriage, a new baby, an adoption — opens a 30-day window where you can update your benefits and add family members.</Notice>
      <Button block onClick={() => setAdding(true)}><Plus size={18} /> Report a life event</Button>

      {events.length === 0 ? (
        <EmptyState icon={<CalendarHeart size={26} />} title="No life events reported" hint="When something changes, report it here so you can adjust your cover in time." />
      ) : (
        <ListCard>
          {events.map((e) => {
            const open = e.windowClosesAt.slice(0, 10) >= today;
            const t = TYPES.find((x) => x.value === e.eventType);
            return (
              <ListRow
                key={e.id}
                icon={t?.icon ?? <CalendarHeart size={18} />}
                title={t?.label ?? e.eventType}
                subtitle={`${fmtDay(e.eventDate)} · ${open ? `window open until ${fmtDay(e.windowClosesAt)}` : `window closed ${fmtDay(e.windowClosesAt)}`}`}
                meta={<Badge tone={open ? "green" : "gray"}>{open ? "Open" : "Closed"}</Badge>}
                onClick={open ? onGoToPlans : undefined}
              />
            );
          })}
        </ListCard>
      )}
      {events.some((e) => e.windowClosesAt.slice(0, 10) >= today) && <p className="px-2 text-center text-[12px] text-muted">Tap an open event to update your plans.</p>}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Report a life event">
        <EventForm onDone={() => setAdding(false)} />
      </Sheet>
    </>
  );
}

function EventForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState("Marriage");
  const [date, setDate] = useState(todayIst());
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => apiPost<LifeEvent>("/benefits/life-events", { eventType: type, eventDate: date }),
    onSuccess: (ev) => {
      toast.success(`Window open until ${fmtDay(ev.windowClosesAt)}`);
      void qc.invalidateQueries({ queryKey: ["benefits"] });
      onDone();
    },
    onError: (e) => setError(errText(e, "Couldn't report the event. Try again.")),
  });

  return (
    <>
      {error && <Notice tone="red">{error}</Notice>}
      <Field label="What happened?">
        <SelectInput value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </SelectInput>
      </Field>
      <Field label="Date of the event" hint="Your 30-day window starts from this date.">
        <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Button block loading={create.isPending} disabled={!date} onClick={() => { setError(null); create.mutate(); }}>Report event</Button>
    </>
  );
}
