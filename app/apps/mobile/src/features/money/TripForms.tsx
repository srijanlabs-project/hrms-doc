import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost, ApiError } from "@/lib/api/client";
import { todayIst } from "@/lib/format";
import { DateInput, SelectInput } from "@/features/leave/fields";
import { Button, Field, Input, Notice, Sheet, Textarea, useToast } from "@/ui/kit";
import { errText, numStr, TRIP_TYPES, type Trip } from "./shared";

/* ------------------------------ new trip ------------------------------ */

interface TripFormState { tripType: string; origin: string; destination: string; startDate: string; endDate: string; estimatedCost: string; purpose: string }
type TripErrors = Partial<Record<keyof TripFormState, string>>;

function validateTrip(f: TripFormState): TripErrors {
  const e: TripErrors = {};
  if (!f.origin.trim()) e.origin = "Where are you travelling from?";
  else if (f.origin.length > 120) e.origin = "Keep this under 120 characters.";
  if (!f.destination.trim()) e.destination = "Where are you going?";
  else if (f.destination.length > 120) e.destination = "Keep this under 120 characters.";
  if (!f.startDate) e.startDate = "Pick a start date.";
  if (!f.endDate) e.endDate = "Pick an end date.";
  else if (f.startDate && f.endDate < f.startDate) e.endDate = "End date is before the start date.";
  if (f.estimatedCost && !(Number(f.estimatedCost) > 0)) e.estimatedCost = "Enter an amount greater than 0, or leave it blank.";
  if (f.purpose.length > 500) e.purpose = "Keep this under 500 characters.";
  return e;
}

export function NewTripSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="New trip request">
      <NewTripForm onDone={onClose} />
    </Sheet>
  );
}

function NewTripForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<TripFormState>({ tripType: "Business", origin: "", destination: "", startDate: todayIst(), endDate: todayIst(), estimatedCost: "", purpose: "" });
  const [errors, setErrors] = useState<TripErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof TripFormState>(k: K, v: TripFormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const create = useMutation({
    mutationFn: () =>
      apiPost<Trip>("/travel/requests", {
        tripType: f.tripType,
        origin: f.origin.trim(),
        destination: f.destination.trim(),
        startDate: f.startDate,
        endDate: f.endDate,
        ...(f.estimatedCost ? { estimatedCost: Number(f.estimatedCost) } : {}),
        ...(f.purpose.trim() ? { purpose: f.purpose.trim() } : {}),
      }),
    onSuccess: () => {
      toast.success("Trip request sent for approval");
      void qc.invalidateQueries({ queryKey: ["travel"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      onDone();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload.fieldErrors?.length) {
        const next: TripErrors = {};
        for (const fe of e.payload.fieldErrors) (next as Record<string, string>)[fe.field] ??= fe.message;
        setErrors(next);
      }
      setFormError(errText(e, "Couldn't send the request. Try again."));
    },
  });

  const submit = () => {
    setFormError(null);
    const v = validateTrip(f);
    setErrors(v);
    if (Object.keys(v).length) return setFormError("Please fix the highlighted fields.");
    create.mutate();
  };

  return (
    <>
      {formError && <Notice tone="red">{formError}</Notice>}
      <Field label="Trip type">
        <SelectInput value={f.tripType} onChange={(e) => set("tripType", e.target.value)}>
          {TRIP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From" error={errors.origin}>
          <Input maxLength={120} value={f.origin} onChange={(e) => set("origin", e.target.value)} placeholder="Bengaluru" autoCapitalize="words" />
        </Field>
        <Field label="To" error={errors.destination}>
          <Input maxLength={120} value={f.destination} onChange={(e) => set("destination", e.target.value)} placeholder="Mumbai" autoCapitalize="words" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date" error={errors.startDate}>
          <DateInput min={todayIst()} value={f.startDate} onChange={(e) => { set("startDate", e.target.value); if (e.target.value && f.endDate < e.target.value) set("endDate", e.target.value); }} />
        </Field>
        <Field label="End date" error={errors.endDate}>
          <DateInput min={f.startDate || todayIst()} value={f.endDate} onChange={(e) => set("endDate", e.target.value)} />
        </Field>
      </div>
      <Field label="Estimated cost (₹, optional)" error={errors.estimatedCost} hint="Flights, stay and local travel — a rough number is fine.">
        <Input inputMode="decimal" value={f.estimatedCost} onChange={(e) => set("estimatedCost", numStr(e.target.value))} placeholder="0" />
      </Field>
      <Field label="Purpose" error={errors.purpose} hint={`${f.purpose.length}/500`}>
        <Textarea maxLength={500} value={f.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="e.g. Client workshop" />
      </Field>
      <Button block loading={create.isPending} onClick={submit}>Submit request</Button>
    </>
  );
}

/* ------------------------------ itinerary leg ------------------------------ */

export const MODES = ["Flight", "Train", "Bus", "Car", "Hotel", "Other"] as const;
export type Mode = (typeof MODES)[number];
const CLASSES = [
  { value: "", label: "Not specified" },
  { value: "Economy", label: "Economy" },
  { value: "PremiumEconomy", label: "Premium economy" },
  { value: "Business", label: "Business" },
  { value: "First", label: "First" },
];

export interface Segment {
  id: string;
  sequence: number;
  mode: Mode | string;
  fromLocation: string;
  toLocation: string;
  departAt: string;
  arriveAt: string | null;
  bookingReference: string | null;
  notes: string | null;
  travelClass: string | null;
  hotelStarRating: number | null;
}

/** `datetime-local` values carry no zone; the app always works in IST, so pin them to +05:30. */
const istIso = (v: string) => `${v.length === 16 ? `${v}:00` : v}+05:30`;

export function AddSegmentSheet({ trip, nextSequence, open, onClose, onAdded }: { trip: Trip; nextSequence: number; open: boolean; onClose: () => void; onAdded: (warning: string | null) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add itinerary leg">
      <SegmentForm trip={trip} nextSequence={nextSequence} onAdded={(w) => { onAdded(w); onClose(); }} />
    </Sheet>
  );
}

function SegmentForm({ trip, nextSequence, onAdded }: { trip: Trip; nextSequence: number; onAdded: (warning: string | null) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("Flight");
  const [from, setFrom] = useState(trip.origin);
  const [to, setTo] = useState(trip.destination);
  const [departAt, setDepartAt] = useState(`${trip.startDate.slice(0, 10)}T09:00`);
  const [arriveAt, setArriveAt] = useState("");
  const [ref, setRef] = useState("");
  const [notes, setNotes] = useState("");
  const [travelClass, setTravelClass] = useState("");
  const [stars, setStars] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const hotel = mode === "Hotel";
  const classy = mode === "Flight" || mode === "Train";

  const add = useMutation({
    mutationFn: () =>
      apiPost<Segment & { warning?: string | null }>(`/travel/requests/${trip.id}/itinerary`, {
        sequence: nextSequence,
        mode,
        fromLocation: from.trim(),
        toLocation: (hotel ? from : to).trim(),
        departAt: istIso(departAt),
        ...(arriveAt ? { arriveAt: istIso(arriveAt) } : {}),
        ...(ref.trim() ? { bookingReference: ref.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(classy && travelClass ? { travelClass } : {}),
        ...(hotel && stars ? { hotelStarRating: Number(stars) } : {}),
      }),
    onSuccess: (seg) => {
      toast.success("Leg added");
      void qc.invalidateQueries({ queryKey: ["travel", "itinerary", trip.id] });
      onAdded(seg.warning ?? null);
    },
    onError: (e) => setFormError(errText(e, "Couldn't add the leg. Try again.")),
  });

  const submit = () => {
    setFormError(null);
    const er: Record<string, string> = {};
    if (!from.trim()) er.from = hotel ? "Enter the city or hotel." : "Where does this leg start?";
    if (!hotel && !to.trim()) er.to = "Where does this leg end?";
    if (from.length > 120 || to.length > 120) er.from = "Keep locations under 120 characters.";
    if (!departAt) er.departAt = hotel ? "Pick the check-in time." : "Pick the departure time.";
    if (arriveAt && departAt && arriveAt < departAt) er.arriveAt = hotel ? "Check-out is before check-in." : "Arrival is before departure.";
    if (ref.length > 120) er.ref = "Keep this under 120 characters.";
    if (notes.length > 500) er.notes = "Keep this under 500 characters.";
    setErrors(er);
    if (Object.keys(er).length) return setFormError("Please fix the highlighted fields.");
    add.mutate();
  };

  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: "" }));
  return (
    <>
      {formError && <Notice tone="red">{formError}</Notice>}
      <Field label="Mode">
        <SelectInput value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </SelectInput>
      </Field>
      {hotel ? (
        <Field label="City / hotel" error={errors.from}>
          <Input value={from} maxLength={120} onChange={(e) => { setFrom(e.target.value); clear("from"); }} />
        </Field>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" error={errors.from}>
            <Input value={from} maxLength={120} onChange={(e) => { setFrom(e.target.value); clear("from"); }} />
          </Field>
          <Field label="To" error={errors.to}>
            <Input value={to} maxLength={120} onChange={(e) => { setTo(e.target.value); clear("to"); }} />
          </Field>
        </div>
      )}
      <Field label={hotel ? "Check-in" : "Departs"} error={errors.departAt}>
        <Input type="datetime-local" value={departAt} onChange={(e) => { setDepartAt(e.target.value); clear("departAt"); }} />
      </Field>
      <Field label={hotel ? "Check-out (optional)" : "Arrives (optional)"} error={errors.arriveAt}>
        <Input type="datetime-local" value={arriveAt} min={departAt || undefined} onChange={(e) => { setArriveAt(e.target.value); clear("arriveAt"); }} />
      </Field>
      {classy && (
        <Field label="Class" hint="Checked against your company's travel policy.">
          <SelectInput value={travelClass} onChange={(e) => setTravelClass(e.target.value)}>
            {CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </SelectInput>
        </Field>
      )}
      {hotel && (
        <Field label="Hotel rating" hint="Checked against your company's stay policy.">
          <SelectInput value={stars} onChange={(e) => setStars(e.target.value)}>
            <option value="">Not specified</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
          </SelectInput>
        </Field>
      )}
      <Field label="Booking reference (optional)" error={errors.ref}>
        <Input value={ref} maxLength={120} autoCapitalize="characters" onChange={(e) => { setRef(e.target.value.toUpperCase()); clear("ref"); }} />
      </Field>
      <Field label="Notes (optional)" error={errors.notes}>
        <Textarea maxLength={500} value={notes} onChange={(e) => { setNotes(e.target.value); clear("notes"); }} className="min-h-20" />
      </Field>
      <Button block loading={add.isPending} onClick={submit}>Add leg</Button>
    </>
  );
}
