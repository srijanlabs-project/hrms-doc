import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Armchair, Bus, CalendarCheck, Car, DoorOpen, MapPin, UserCheck, UserPlus, Users, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate, fmtTime, todayIst } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Field, Input, ListCard, Notice, Screen, SectionTitle, Segmented, Sheet, Textarea, useToast } from "@/ui/kit";
import { Async, dateOnly, DateInput, errMsg, getPath, useGet } from "./shared";

interface Resource { id: string; type: string; name: string; location: string | null; capacity: number }
interface Booking { id: string; bookingDate: string; notes: string | null; status: string; resource: { id: string; type: string; name: string; capacity: number } }
interface Visitor { id: string; fullName: string; company: string | null; phone: string | null; email: string | null; purpose: string | null; scheduledAt: string; status: string; passCode?: string | null }

type Tab = "book" | "mine" | "visitors";

const TYPE_ICON: Record<string, LucideIcon> = { Desk: Armchair, Room: DoorOpen, Parking: Car, Shuttle: Bus, Cafeteria: UtensilsCrossed };
const TYPE_LABEL: Record<string, string> = { Desk: "Desks", Room: "Rooms", Parking: "Parking", Shuttle: "Shuttle", Cafeteria: "Cafeteria" };
const TYPE_ORDER = ["Desk", "Room", "Parking", "Cafeteria", "Shuttle"];
const BOOKING_TONE: Record<string, "green" | "red" | "gray"> = { Confirmed: "green", Cancelled: "red" };
const VISIT_TONE: Record<string, "amber" | "green" | "blue" | "gray" | "red"> = { Requested: "amber", Approved: "green", CheckedIn: "blue", CheckedOut: "gray", Cancelled: "red", Expired: "gray" };
const VISIT_LABEL: Record<string, string> = { Requested: "Awaiting confirmation", Approved: "Confirmed", CheckedIn: "Checked in", CheckedOut: "Checked out", Cancelled: "Cancelled", Expired: "Expired" };

const typeLabel = (t: string) => TYPE_LABEL[t] ?? t;

/* ------------------------------ book ------------------------------ */

function BookSheet({ resource, onClose }: { resource: Resource | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [date, setDate] = useState(todayIst());
  const [notes, setNotes] = useState("");
  const book = useMutation({
    mutationFn: (b: { resourceId: string; bookingDate: string; notes?: string }) => apiPost("/workplace/bookings", b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "bookings"] });
      toast.success(`Booked ${resource?.name} for ${fmtDate(date)}`);
      onClose();
    },
  });
  useEffect(() => {
    if (!resource) return;
    setDate(todayIst());
    setNotes("");
    book.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource?.id]);

  const bad = !date || date < todayIst();
  return (
    <Sheet open={!!resource} onClose={onClose} title={resource ? `Book ${resource.name}` : "Book"}>
      {resource && (
        <>
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <MapPin size={14} /> {resource.location ?? "No location set"} · {resource.capacity === 1 ? "1 seat per day" : `${resource.capacity} places per day`}
          </p>
          <Field label="Date" error={bad ? "Pick today or a future date" : undefined} hint="Bookings are for the whole day.">
            <DateInput value={date} min={todayIst()} onChange={(e) => { setDate(e.target.value); book.reset(); }} />
          </Field>
          <Field label="Note (optional)" hint={`${notes.length}/300`}>
            <Textarea value={notes} maxLength={300} className="min-h-20" onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Team workshop, 6 people" />
          </Field>
          {book.isError && <Notice tone="red">{errMsg(book.error)}</Notice>}
          <Button block disabled={bad} loading={book.isPending} onClick={() => book.mutate({ resourceId: resource.id, bookingDate: date, ...(notes.trim() ? { notes: notes.trim() } : {}) })}>
            Confirm booking
          </Button>
        </>
      )}
    </Sheet>
  );
}

function BookTab() {
  const q = useGet(["workplace", "resources"], getPath<Resource[]>("/workplace/resources"), { staleTime: 60_000 });
  const [type, setType] = useState<string>("all");
  const [picked, setPicked] = useState<Resource | null>(null);
  const types = useMemo(() => {
    const present = [...new Set((q.data ?? []).map((r) => r.type))];
    return present.sort((a, b) => (TYPE_ORDER.indexOf(a) < 0 ? 99 : TYPE_ORDER.indexOf(a)) - (TYPE_ORDER.indexOf(b) < 0 ? 99 : TYPE_ORDER.indexOf(b)));
  }, [q.data]);

  return (
    <>
      <Async<Resource[]>
        query={q}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<Armchair size={26} />} title="Nothing to book yet" hint="Desks, rooms and parking spots your office offers will appear here." />
          </Card>
        }
      >
        {(d) => {
          const shown = d.filter((r) => type === "all" || r.type === type);
          return (
            <>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Space type">
                {["all", ...types].map((t) => (
                  <button
                    key={t}
                    role="tab"
                    aria-selected={type === t}
                    onClick={() => setType(t)}
                    className={`h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition ${type === t ? "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white shadow-[0_3px_10px_rgba(107,143,58,0.35)]" : "glass text-ink/75"}`}
                  >
                    {t === "all" ? "All" : typeLabel(t)}
                  </button>
                ))}
              </div>
              <div className="space-y-3">
                {shown.map((r) => {
                  const Icon = TYPE_ICON[r.type] ?? Armchair;
                  return (
                    <Card key={r.id} onClick={() => setPicked(r)}>
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><Icon size={22} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold">{r.name}</p>
                          <p className="flex items-center gap-1 truncate text-[13px] text-muted"><MapPin size={12} className="shrink-0" />{r.location ?? typeLabel(r.type)}</p>
                        </div>
                        <div className="text-right">
                          <p className="flex items-center justify-end gap-1 text-[12px] text-muted"><Users size={12} />{r.capacity}</p>
                          <span className="text-[13px] font-semibold text-brand-700">Book</span>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          );
        }}
      </Async>
      <BookSheet resource={picked} onClose={() => setPicked(null)} />
    </>
  );
}

/* ------------------------------ my bookings ------------------------------ */

function MineTab({ goBook }: { goBook: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useGet(["workplace", "bookings", "mine"], getPath<Booking[]>("/workplace/bookings/mine"));
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const cancel = useMutation({
    mutationFn: (id: string) => apiPost(`/workplace/bookings/${id}/cancel`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "bookings"] });
      toast.success("Booking cancelled");
      setCancelling(null);
    },
  });

  const today = todayIst();
  return (
    <>
      <Async<Booking[]>
        query={q}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<CalendarCheck size={26} />} title="No bookings yet" hint="Reserve a desk, room or parking spot for the days you're in." action={<Button size="sm" variant="secondary" onClick={goBook}>Book a space</Button>} />
          </Card>
        }
      >
        {(d) => {
          const upcoming = d.filter((b) => b.status === "Confirmed" && dateOnly(b.bookingDate) >= today).sort((a, b) => a.bookingDate.localeCompare(b.bookingDate));
          const past = d.filter((b) => !upcoming.includes(b)).sort((a, b) => b.bookingDate.localeCompare(a.bookingDate));
          const row = (b: Booking, canCancel: boolean) => {
            const Icon = TYPE_ICON[b.resource.type] ?? Armchair;
            return (
              <div key={b.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><Icon size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{b.resource.name}</p>
                  <p className="truncate text-[13px] text-muted">{fmtDate(b.bookingDate, { weekday: "short", day: "numeric", month: "short" })}{b.notes ? ` · ${b.notes}` : ""}</p>
                </div>
                {canCancel ? (
                  <Button size="sm" variant="outline" className="min-h-11" onClick={() => setCancelling(b)} aria-label={`Cancel booking of ${b.resource.name}`}>Cancel</Button>
                ) : (
                  <Badge tone={BOOKING_TONE[b.status] ?? "gray"}>{b.status === "Confirmed" ? "Done" : b.status}</Badge>
                )}
              </div>
            );
          };
          return (
            <>
              <SectionTitle>Upcoming</SectionTitle>
              {upcoming.length ? <ListCard>{upcoming.map((b) => row(b, true))}</ListCard> : <Card><p className="text-center text-[13px] text-muted">Nothing booked ahead.</p></Card>}
              {past.length > 0 && (
                <>
                  <SectionTitle>Past &amp; cancelled</SectionTitle>
                  <ListCard>{past.slice(0, 20).map((b) => row(b, false))}</ListCard>
                </>
              )}
            </>
          );
        }}
      </Async>

      <Sheet open={!!cancelling} onClose={() => setCancelling(null)} title="Cancel this booking?">
        {cancelling && (
          <>
            <p className="text-[14px]">{cancelling.resource.name} on {fmtDate(cancelling.bookingDate)} will be released for others.</p>
            {cancel.isError && <Notice tone="red">{errMsg(cancel.error)}</Notice>}
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => setCancelling(null)}>Keep it</Button>
              <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(cancelling.id)}>Cancel booking</Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

/* ------------------------------ visitors ------------------------------ */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function VisitorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ fullName: "", company: "", phone: "", email: "", purpose: "", date: todayIst(), time: "10:00" });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const create = useMutation({
    mutationFn: (b: Record<string, string>) => apiPost("/workplace/visitors", b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "visitors"] });
      toast.success("Visitor pre-registered");
      onClose();
    },
  });
  useEffect(() => {
    if (!open) return;
    setF({ fullName: "", company: "", phone: "", email: "", purpose: "", date: todayIst(), time: "10:00" });
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const nameBad = !f.fullName.trim();
  const emailBad = !!f.email.trim() && !EMAIL.test(f.email.trim());
  const whenBad = !f.date || !f.time || f.date < todayIst();
  const submit = () => {
    setTouched(true);
    if (nameBad || emailBad || whenBad) return;
    const body: Record<string, string> = { fullName: f.fullName.trim(), scheduledAt: `${f.date}T${f.time}:00+05:30` };
    if (f.company.trim()) body.company = f.company.trim();
    if (f.phone.trim()) body.phone = f.phone.trim();
    if (f.email.trim()) body.email = f.email.trim();
    if (f.purpose.trim()) body.purpose = f.purpose.trim();
    create.mutate(body);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Pre-register a visitor">
      <Field label="Visitor's name" error={touched && nameBad ? "Required" : undefined}>
        <Input value={f.fullName} maxLength={120} onChange={set("fullName")} placeholder="Full name" autoComplete="off" />
      </Field>
      <Field label="Company (optional)">
        <Input value={f.company} maxLength={120} onChange={set("company")} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone (optional)">
          <Input type="tel" inputMode="tel" value={f.phone} maxLength={30} onChange={set("phone")} autoComplete="off" />
        </Field>
        <Field label="Email (optional)" error={touched && emailBad ? "Not a valid email" : undefined}>
          <Input type="email" inputMode="email" value={f.email} onChange={set("email")} autoComplete="off" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" error={touched && whenBad ? "Pick today or later" : undefined}>
          <DateInput value={f.date} min={todayIst()} onChange={set("date")} />
        </Field>
        <Field label="Arrival time">
          <Input type="time" value={f.time} onChange={set("time")} />
        </Field>
      </div>
      <Field label="Purpose (optional)" hint={`${f.purpose.length}/300`}>
        <Textarea value={f.purpose} maxLength={300} className="min-h-20" onChange={set("purpose")} placeholder="e.g. Vendor demo" />
      </Field>
      {create.isError && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>Register visitor</Button>
    </Sheet>
  );
}

function VisitorsTab() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useGet(["workplace", "visitors", "mine"], getPath<Visitor[]>("/workplace/visitors/mine"));
  const [open, setOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<Visitor | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "cancel" }) => apiPost(`/workplace/visitors/${id}/${action}`),
    onMutate: ({ id }) => setBusy(id),
    onSuccess: (_d, { action }) => {
      void qc.invalidateQueries({ queryKey: ["workplace", "visitors"] });
      toast.success(action === "approve" ? "Visit confirmed" : "Visit cancelled");
      setConfirmCancel(null);
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => setBusy(null),
  });

  return (
    <>
      <Button block onClick={() => setOpen(true)}>
        <UserPlus size={20} />
        Pre-register a visitor
      </Button>
      <SectionTitle>My visitors</SectionTitle>
      <Async<Visitor[]>
        query={q}
        isEmpty={(d) => d.length === 0}
        empty={
          <Card>
            <EmptyState icon={<UserCheck size={26} />} title="No visitors yet" hint="Pre-register guests so reception can welcome them without delay." />
          </Card>
        }
      >
        {(d) => (
          <div className="space-y-3">
            {[...d].sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)).map((v) => {
              const live = v.status === "Requested" || v.status === "Approved";
              return (
                <Card key={v.id}>
                  <div className="flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><UserCheck size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{v.fullName}</p>
                      <p className="truncate text-[13px] text-muted">{[v.company, v.purpose].filter(Boolean).join(" · ") || "Visitor"}</p>
                      <p className="mt-1 text-[13px]">{fmtDate(v.scheduledAt, { weekday: "short", day: "numeric", month: "short" })} · {fmtTime(v.scheduledAt)}</p>
                    </div>
                    <Badge tone={VISIT_TONE[v.status] ?? "gray"}>{VISIT_LABEL[v.status] ?? v.status}</Badge>
                  </div>
                  {v.passCode && live && (
                    <div className="mt-3 rounded-2xl bg-brand-50/90 px-4 py-2.5 text-center" aria-label={`Visitor pass code ${v.passCode.split("").join(" ")}`}>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Visitor pass code</p>
                      <p className="font-mono text-[24px] font-bold tracking-[0.3em] text-brand-800">{v.passCode}</p>
                      <p className="text-[12px] text-muted">Share this with {v.fullName.split(" ")[0]} — reception asks for it at check-in.</p>
                    </div>
                  )}
                  {live && (
                    <div className="mt-3 flex gap-2">
                      {v.status === "Requested" && (
                        <Button size="sm" className="min-h-11 flex-1" loading={busy === v.id && act.variables?.action === "approve"} onClick={() => act.mutate({ id: v.id, action: "approve" })}>
                          Confirm visit
                        </Button>
                      )}
                      <Button size="sm" variant="outline" className="min-h-11 flex-1" onClick={() => setConfirmCancel(v)}>
                        Cancel
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </Async>

      <VisitorSheet open={open} onClose={() => setOpen(false)} />
      <Sheet open={!!confirmCancel} onClose={() => setConfirmCancel(null)} title="Cancel this visit?">
        {confirmCancel && (
          <>
            <p className="text-[14px]">{confirmCancel.fullName} on {fmtDate(confirmCancel.scheduledAt)} will be cancelled and reception informed.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => setConfirmCancel(null)}>Keep it</Button>
              <Button variant="danger" loading={act.isPending && act.variables?.action === "cancel"} onClick={() => act.mutate({ id: confirmCancel.id, action: "cancel" })}>Cancel visit</Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

/* ------------------------------ screen ------------------------------ */

export function BookingsScreen() {
  const [tab, setTab] = useState<Tab>("book");
  return (
    <Screen title="Desks, rooms & visitors" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "book", label: "Book a space" },
          { value: "mine", label: "My bookings" },
          { value: "visitors", label: "Visitors" },
        ]}
      />
      {tab === "book" && <BookTab />}
      {tab === "mine" && <MineTab goBook={() => setTab("book")} />}
      {tab === "visitors" && <VisitorsTab />}
    </Screen>
  );
}
