import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Award, ChevronLeft, Crown, Handshake, Lightbulb, PartyPopper, Rocket, Search, Smile, Sparkles, UserRoundX, X, type LucideIcon } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { relativeTime } from "@/lib/format";
import { Avatar, Button, Card, EmptyState, Field, LoadingList, Sheet, Textarea, useToast } from "@/ui/kit";
import { cx, errMsg, QueryError } from "./shared";
import { RECOGNITION_VALUES, type Recognition, type RecognitionValue } from "./types";

export const VALUE_META: Record<RecognitionValue, { icon: LucideIcon; blurb: string }> = {
  Teamwork: { icon: Handshake, blurb: "Great collaboration" },
  Innovation: { icon: Lightbulb, blurb: "A fresh idea" },
  "Customer Focus": { icon: Smile, blurb: "Delighted a customer" },
  Excellence: { icon: Award, blurb: "Outstanding quality" },
  Leadership: { icon: Crown, blurb: "Led by example" },
  "Going the Extra Mile": { icon: Rocket, blurb: "Above and beyond" },
};
const metaFor = (value: string) => VALUE_META[value as RecognitionValue] ?? { icon: Sparkles, blurb: "" };

export const DEFAULT_POINTS = 10; // what the API awards when `points` is omitted — we never send a custom amount

/* ------------------------------- card ------------------------------- */

export function RecognitionCard({ r, meId }: { r: Recognition; meId?: string }) {
  const { icon: Icon } = metaFor(r.value);
  const forMe = r.toEmployeeId === meId;
  const fromMe = r.fromEmployeeId === meId;
  return (
    <Card className={forMe ? "!bg-brand-50/90 ring-1 ring-brand-300/60" : undefined}>
      <article>
        <div className="flex items-center gap-2.5">
          <div className="flex -space-x-2">
            <Avatar name={r.fromEmployee.legalName} size={38} />
            <Avatar name={r.toEmployee.legalName} size={38} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-snug">
              <span className="font-semibold">{fromMe ? "You" : r.fromEmployee.legalName}</span>
              <span className="text-muted"> recognised </span>
              <span className="font-semibold">{forMe ? "you" : r.toEmployee.legalName}</span>
            </p>
            <p className="text-[12px] text-muted">{relativeTime(r.createdAt)}</p>
          </div>
          {r.points > 0 && <span className="shrink-0 rounded-full bg-brand-100 px-2.5 py-1 text-[12px] font-bold text-brand-800">+{r.points}</span>}
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#7ba044] to-[#5f8232] px-3 py-1.5 text-[12px] font-semibold text-white">
          <Icon size={14} /> {r.value}
        </div>
        <p className="mt-2.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink/90">“{r.message}”</p>
      </article>
    </Card>
  );
}

/* -------------------------- colleague picker data -------------------------- */

/** Work-appropriate subset only — the HR record also holds personal email/mobile/DOB, which never leaves queryFn. */
export interface Colleague {
  id: string;
  name: string;
  department: string | null;
}
interface RawEmployee {
  id: string;
  legalName: string;
  preferredName: string | null;
  status: string;
  department: { name: string } | null;
}
const HIDDEN_STATUSES = new Set(["Draft", "Separated", "Archived"]);

async function loadColleagues(): Promise<Colleague[]> {
  const raw = await apiGet<RawEmployee[]>("/people/employees");
  return raw.filter((e) => !HIDDEN_STATUSES.has(e.status)).map((e) => ({ id: e.id, name: e.preferredName || e.legalName, department: e.department?.name ?? null }));
}

/* ------------------------------ kudos sheet ------------------------------ */

const STARTERS = ["Thank you for ", "Great job on ", "I really appreciated "];

export function KudosSheet({ open, onClose, initialValue }: { open: boolean; onClose: () => void; initialValue?: RecognitionValue }) {
  return (
    <Sheet open={open} onClose={onClose} title="Give kudos">
      <KudosBody onClose={onClose} initialValue={initialValue} />
    </Sheet>
  );
}

function KudosBody({ onClose, initialValue }: { onClose: () => void; initialValue?: RecognitionValue }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [person, setPerson] = useState<Colleague | null>(null);
  const [picking, setPicking] = useState(false);
  const [value, setValue] = useState<RecognitionValue | null>(initialValue ?? null);
  const [message, setMessage] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: () => apiPost<Recognition>("/experience/recognitions", { toEmployeeId: person!.id, value, message: message.trim() }),
    onSuccess: () => {
      setSentTo(person!.name);
      void qc.invalidateQueries({ queryKey: ["engage", "recognitions"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center px-2 pb-2 pt-4 text-center">
        <div className="relative grid h-24 w-24 place-items-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-brand-300/50" />
          <span className="relative grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-brand-300 to-brand-600 text-white shadow-lg">
            <PartyPopper size={36} />
          </span>
        </div>
        <h3 className="mt-4 text-[20px] font-bold">Kudos sent!</h3>
        <p className="mt-1 max-w-64 text-[14px] text-muted">{sentTo} just got a nice surprise, and {DEFAULT_POINTS} reward points. Thanks for spreading the good vibes.</p>
        <div className="mt-5 flex w-full gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => { setSentTo(null); setPerson(null); setValue(null); setMessage(""); }}>
            Give another
          </Button>
          <Button className="flex-1" onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  }

  if (picking) return <Picker excludeId={me?.employee.id} onBack={() => setPicking(false)} onPick={(c) => { setPerson(c); setPicking(false); }} />;

  const trimmed = message.trim();
  const ready = !!person && !!value && trimmed.length > 0 && message.length <= 500;
  return (
    <>
      <Field label="Who do you want to recognise?">
        <button type="button" onClick={() => setPicking(true)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-white/85 px-3.5 py-2 text-left active:bg-white">
          {person ? (
            <>
              <Avatar name={person.name} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{person.name}</span>
                {person.department && <span className="block truncate text-[12px] text-muted">{person.department}</span>}
              </span>
              <span className="text-[13px] font-semibold text-brand-700">Change</span>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-[15px] text-slate-400">Choose a colleague</span>
              <ArrowRight size={18} className="text-muted" />
            </>
          )}
        </button>
      </Field>

      <div className="space-y-1.5">
        <span className="text-[13px] font-medium text-ink/80">What are you recognising?</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Recognition value">
          {RECOGNITION_VALUES.map((v) => {
            const { icon: Icon, blurb } = VALUE_META[v];
            const on = value === v;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setValue(v)}
                className={cx("flex min-h-[68px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition", on ? "border-brand-600 bg-brand-100/80 ring-2 ring-brand-300/70" : "border-line bg-white/80 active:bg-brand-50")}
              >
                <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", on ? "bg-brand-600 text-white" : "bg-brand-100/80 text-brand-700")}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold leading-tight">{v}</span>
                  <span className="block text-[11px] leading-tight text-muted">{blurb}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <Field label="Your message">
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell them what they did and why it mattered…" maxLength={520} aria-label="Message" />
      </Field>
      <div className="-mt-2 flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {!message &&
            STARTERS.map((s) => (
              <button key={s} type="button" onClick={() => setMessage(s)} className="min-h-9 rounded-full bg-brand-100/70 px-3 text-[12px] font-medium text-brand-800 active:bg-brand-200">
                {s.trim()}…
              </button>
            ))}
        </div>
        <span className={cx("shrink-0 text-[12px]", message.length > 500 ? "text-red-600" : "text-muted")}>{message.length}/500</span>
      </div>

      <p className="flex items-center gap-2 rounded-xl bg-brand-100/60 px-3.5 py-2.5 text-[13px] text-brand-800">
        <Sparkles size={16} className="shrink-0" /> {person ? person.name.split(" ")[0] : "They"} will earn {DEFAULT_POINTS} reward points.
      </p>
      <Button block loading={send.isPending} disabled={!ready} onClick={() => send.mutate()}>
        Send kudos
      </Button>
    </>
  );
}

function Picker({ excludeId, onBack, onPick }: { excludeId?: string; onBack: () => void; onPick: (c: Colleague) => void }) {
  const q = useQuery({ queryKey: ["engage", "colleagues"], queryFn: loadColleagues, staleTime: 5 * 60_000 });
  const [text, setText] = useState("");
  const results = useMemo(() => {
    const terms = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (q.data ?? [])
      .filter((c) => c.id !== excludeId)
      .filter((c) => {
        const hay = `${c.name} ${c.department ?? ""}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
      .slice(0, 60);
  }, [q.data, text, excludeId]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button aria-label="Back" onClick={onBack} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100/70 text-brand-800">
          <ChevronLeft size={22} />
        </button>
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search by name or department"
            aria-label="Search colleagues"
            className="h-12 w-full rounded-2xl border border-line bg-white/85 pl-10 pr-11 text-[15px] outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden"
          />
          {text && (
            <button aria-label="Clear search" onClick={() => setText("")} className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-muted">
              <X size={18} />
            </button>
          )}
        </div>
      </div>
      {q.isLoading ? (
        <LoadingList rows={5} />
      ) : q.isError ? (
        <QueryError error={q.error} onRetry={() => void q.refetch()} what="The colleague list" />
      ) : results.length === 0 ? (
        <EmptyState icon={<UserRoundX size={26} />} title="No one found" hint={text ? "Try a different name or department." : "There are no colleagues to recognise yet."} />
      ) : (
        <ul className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
          {results.map((c) => (
            <li key={c.id}>
              <button onClick={() => onPick(c)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left active:bg-brand-50/80">
                <Avatar name={c.name} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{c.name}</span>
                  {c.department && <span className="block truncate text-[12px] text-muted">{c.department}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
