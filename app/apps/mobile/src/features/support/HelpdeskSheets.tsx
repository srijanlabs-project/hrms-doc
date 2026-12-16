import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Star } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, relativeTime } from "@/lib/format";
import { Badge, Button, Card, ErrorState, Field, Input, Notice, SectionTitle, Sheet, Skeleton, Textarea, useToast } from "@/ui/kit";
import { SelectInput } from "@/features/leave/fields";
import { DetailRow, errorText, fieldErrorsOf } from "./support-kit";
import { CATEGORIES, PRIORITIES, QUEUES, isActive, priorityTone, queueLabel, slaTag, statusLabel, statusTone, type Article, type Priority, type Queue, type Ticket, type TicketDetail } from "./helpdesk-model";

export const TICKETS_KEY = ["support", "tickets"] as const;
const ticketKey = (id: string) => ["support", "ticket", id] as const;

/* ------------------------------ raise a ticket ------------------------------ */

interface Draft { queue: Queue; category: string; priority: Priority; subject: string; description: string }
const blank = (queue: Queue = "HR"): Draft => ({ queue, category: CATEGORIES[queue][0]!, priority: "Medium", subject: "", description: "" });

export function RaiseTicketSheet({ open, onClose, fromArticle, onCreated }: { open: boolean; onClose: () => void; fromArticle: Article | null; onCreated: (t: Ticket) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Opening from an article ("Still need help?") pre-fills the queue and subject. Otherwise the draft is kept
  // across close/open so an accidental dismiss doesn't lose what the user typed.
  useEffect(() => {
    if (!open || !fromArticle) return;
    const q = (QUEUES.some((x) => x.value === fromArticle.queue) ? fromArticle.queue : "HR") as Queue;
    setDraft({ ...blank(q), subject: `Help with: ${fromArticle.title}`.slice(0, 150) });
    setErrors({});
    setFormError(null);
  }, [open, fromArticle]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const create = useMutation({
    mutationFn: () =>
      apiPost<Ticket>("/helpdesk/tickets", {
        queue: draft.queue,
        category: draft.category,
        priority: draft.priority,
        subject: draft.subject.trim(),
        description: draft.description.trim(),
      }),
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: TICKETS_KEY });
      toast.success("Ticket raised. We'll notify you when there's a reply.");
      setDraft(blank());
      setErrors({});
      setFormError(null);
      onClose();
      onCreated(t);
    },
    onError: (e) => {
      setErrors((prev) => ({ ...prev, ...(fieldErrorsOf(e) as Partial<Record<keyof Draft, string>>) }));
      setFormError(errorText(e, "Couldn't raise the ticket. Try again."));
    },
  });

  const submit = () => {
    setFormError(null);
    const next: typeof errors = {};
    if (!draft.subject.trim()) next.subject = "Add a short subject.";
    if (!draft.description.trim()) next.description = "Tell us what's going on.";
    setErrors(next);
    if (Object.keys(next).length) return setFormError("Please fix the highlighted fields.");
    create.mutate();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Raise a ticket">
      {formError && <Notice tone="red">{formError}</Notice>}
      <Field label="Who should handle this?" hint={QUEUES.find((q) => q.value === draft.queue)?.hint}>
        <SelectInput
          value={draft.queue}
          onChange={(e) => {
            const q = e.target.value as Queue;
            setDraft((d) => ({ ...d, queue: q, category: CATEGORIES[q][0]! }));
          }}
        >
          {QUEUES.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category">
          <SelectInput value={draft.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES[draft.queue].map((c) => <option key={c} value={c}>{c}</option>)}
          </SelectInput>
        </Field>
        <Field label="Priority">
          <SelectInput value={draft.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.value}</option>)}
          </SelectInput>
        </Field>
      </div>
      <p className="-mt-2 px-1 text-xs text-muted">{PRIORITIES.find((p) => p.value === draft.priority)?.label}</p>
      <Field label="Subject" error={errors.subject}>
        <Input maxLength={150} value={draft.subject} onChange={(e) => set("subject", e.target.value)} placeholder="e.g. Can't connect to office Wi-Fi" />
      </Field>
      <Field label="Description" error={errors.description} hint={`${draft.description.length}/4000`}>
        <Textarea maxLength={4000} className="min-h-32" value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder="What happened, since when, and what have you tried?" />
      </Field>
      <Button block loading={create.isPending} onClick={submit}>Submit ticket</Button>
    </Sheet>
  );
}

/* ------------------------------ ticket detail ------------------------------ */

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex justify-center gap-1" role="radiogroup" aria-label="Rate the support you received">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => onChange(value === n ? 0 : n)} className="grid h-11 w-11 place-items-center rounded-full active:bg-brand-100/70">
          <Star size={26} className={n <= value ? "fill-[#e9b949] text-[#e9b949]" : "text-slate-300"} />
        </button>
      ))}
    </div>
  );
}

export function TicketDetailSheet({ ticket, onClose }: { ticket: Ticket | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { me } = useAuth();
  const [reply, setReply] = useState("");
  const [rating, setRating] = useState(0);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const id = ticket?.id;

  // Fresh composer state per ticket.
  useEffect(() => {
    setReply("");
    setRating(0);
    setConfirmReopen(false);
  }, [id]);

  const q = useQuery({
    queryKey: ticketKey(id ?? "none"),
    queryFn: () => apiGet<TicketDetail>(`/helpdesk/tickets/${id}`),
    enabled: !!id,
    refetchInterval: 30_000,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ticketKey(id ?? "none") });
    void qc.invalidateQueries({ queryKey: TICKETS_KEY });
  };

  const send = useMutation({
    mutationFn: () => apiPost(`/helpdesk/tickets/${id}/comments`, { body: reply.trim() }),
    onSuccess: () => {
      setReply("");
      toast.success("Reply sent");
      refresh();
    },
    onError: (e) => toast.error(errorText(e, "Couldn't send your reply.")),
  });

  const close = useMutation({
    mutationFn: () => apiPost(`/helpdesk/tickets/${id}/close`, rating ? { satisfactionRating: rating } : {}),
    onSuccess: () => {
      toast.success("Ticket closed. Thanks for the feedback!");
      refresh();
    },
    onError: (e) => toast.error(errorText(e, "Couldn't close the ticket.")),
  });

  const reopen = useMutation({
    mutationFn: () => apiPost(`/helpdesk/tickets/${id}/reopen`),
    onSuccess: () => {
      setConfirmReopen(false);
      toast.success("Ticket reopened");
      refresh();
    },
    onError: (e) => toast.error(errorText(e, "Couldn't reopen the ticket.")),
  });

  if (!ticket) return null;
  const t: Ticket = q.data ?? ticket;
  const sla = slaTag(t);
  const comments = q.data?.comments ?? [];
  const closed = t.status === "Closed";

  return (
    <Sheet open onClose={onClose} title="Ticket details">
      <Card className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
          <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
          {sla && <Badge tone={sla.tone}>{sla.label}</Badge>}
        </div>
        <p className="text-[17px] font-semibold leading-snug">{t.subject}</p>
        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink/85">{t.description}</p>
      </Card>

      <div className="divide-y divide-line/70">
        <DetailRow label="Team">{queueLabel(t.queue)} · {t.category}</DetailRow>
        <DetailRow label="Raised">{fmtDate(t.createdAt)}</DetailRow>
        <DetailRow label="Assigned to">{t.assignedAgent?.legalName ?? "Not assigned yet"}</DetailRow>
        {isActive(t) && t.dueAt && <DetailRow label="Target">{fmtDate(t.dueAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</DetailRow>}
        {t.resolvedAt && <DetailRow label="Resolved">{fmtDate(t.resolvedAt)}</DetailRow>}
        {closed && t.satisfactionRating ? <DetailRow label="Your rating">{"★".repeat(t.satisfactionRating)}</DetailRow> : null}
      </div>

      {t.status === "Resolved" && <Notice tone="green">Support marked this as resolved. Close it if you're all set, or reply below if it isn't fixed.</Notice>}
      {closed && <Notice>This ticket is closed. Reopen it if you still need help.</Notice>}

      <SectionTitle>Conversation</SectionTitle>
      {q.isLoading ? (
        <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
      ) : q.isError && !q.data ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : comments.length === 0 ? (
        <p className="rounded-2xl bg-brand-50/80 px-4 py-5 text-center text-[13px] text-muted">No replies yet. We'll notify you when support responds.</p>
      ) : (
        <ul className="space-y-2.5">
          {comments.map((c) => {
            const mine = c.authorUserId === me?.user.id;
            return (
              <li key={c.id} className={mine ? "ml-8" : "mr-8"}>
                <div className={mine ? "rounded-2xl rounded-br-md bg-brand-100/80 px-3.5 py-2.5" : "glass rounded-2xl rounded-bl-md px-3.5 py-2.5"}>
                  <p className="whitespace-pre-wrap break-words text-[14px] leading-snug">{c.body}</p>
                </div>
                <p className={`mt-1 px-1 text-[11px] text-muted ${mine ? "text-right" : ""}`}>{mine ? "You" : "Support"} · {relativeTime(c.createdAt)}</p>
              </li>
            );
          })}
        </ul>
      )}

      {!closed && (
        <div className="space-y-2">
          <Field label="Reply" hint={`${reply.length}/2000`}>
            <Textarea maxLength={2000} className="min-h-20" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Add more details or answer a question…" />
          </Field>
          <Button block variant="secondary" loading={send.isPending} disabled={!reply.trim()} onClick={() => send.mutate()}>
            <Send size={16} /> Send reply
          </Button>
        </div>
      )}

      {t.status === "Resolved" && (
        <Card className="space-y-2">
          <p className="text-center text-[14px] font-medium">How was the support? <span className="font-normal text-muted">(optional)</span></p>
          <Stars value={rating} onChange={setRating} />
          <Button block loading={close.isPending} onClick={() => close.mutate()}>Close ticket</Button>
        </Card>
      )}

      {closed &&
        (confirmReopen ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setConfirmReopen(false)}>Keep closed</Button>
            <Button loading={reopen.isPending} onClick={() => reopen.mutate()}>Yes, reopen</Button>
          </div>
        ) : (
          <Button block variant="secondary" onClick={() => setConfirmReopen(true)}>Reopen this ticket</Button>
        ))}
    </Sheet>
  );
}
