import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ApiError, apiPost } from "@/lib/api/client";
import { Avatar, Button, Field, Notice, Sheet, Textarea } from "@/ui/kit";
import { decidePath, KIND_META, type ApprovalItem } from "./approvals-model";

export type Decision = "approve" | "reject";

/** Confirm step for approve / reject, with an optional (reject: required) note. Server errors are shown verbatim and keep the sheet open. */
export function DecisionSheet({ target, onClose, onDone }: { target: { item: ApprovalItem; decision: Decision } | null; onClose: () => void; onDone: (item: ApprovalItem, decision: Decision) => void }) {
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  const decide = useMutation({
    mutationFn: ({ item, decision, note }: { item: ApprovalItem; decision: Decision; note: string }) =>
      apiPost(decidePath(item.kind, item.id, decision), { note: note.trim() || undefined }),
    onSuccess: (_d, v) => onDone(v.item, v.decision),
  });

  useEffect(() => {
    setNote("");
    setTouched(false);
    decide.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.item.id, target?.decision]);

  const item = target?.item;
  const reject = target?.decision === "reject";
  const noteMissing = reject && !note.trim();
  const error = decide.error instanceof ApiError ? decide.error.friendly : decide.error ? (decide.error as Error).message : null;

  const submit = () => {
    if (!target) return;
    setTouched(true);
    if (noteMissing) return;
    decide.mutate({ item: target.item, decision: target.decision, note });
  };

  return (
    <Sheet open={!!target} onClose={() => !decide.isPending && onClose()} title={reject ? "Reject request" : "Approve request"}>
      {item && (
        <>
          <div className="flex items-center gap-3 rounded-2xl bg-brand-50/80 p-3">
            <Avatar name={item.requesterName} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{item.requesterName}</p>
              <p className="truncate text-[13px] text-muted">
                {KIND_META[item.kind].label} · {item.title}
                {item.highlight ? ` · ${item.highlight}` : ""}
              </p>
            </div>
          </div>

          <Field
            label={reject ? "Reason for rejecting" : "Note (optional)"}
            error={touched && noteMissing ? "Please tell the requester why you're rejecting." : undefined}
            hint={`${note.length}/500`}
          >
            <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={reject ? "Required — shared with the requester" : "Add a comment for the requester"} />
          </Field>

          {error && <Notice tone="red">{error}</Notice>}

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={onClose} disabled={decide.isPending}>
              Back
            </Button>
            <Button variant={reject ? "danger" : "primary"} loading={decide.isPending} onClick={submit}>
              {reject ? "Reject" : "Approve"}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
