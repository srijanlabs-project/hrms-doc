import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listChannelMessages, sendChannelMessage } from "../../lib/api/communication";
import { ApiError } from "../../lib/api/http";
import type { ChannelMessageLog } from "../../lib/api/types";

const CHANNELS: ChannelMessageLog["channel"][] = ["Email", "Sms", "Push", "WhatsApp"];

/** Multi-channel notification abstraction — one send form regardless of Email/Sms/Push/WhatsApp, plus the delivery log. */
export function ChannelMessagesPanel() {
  const queryClient = useQueryClient();
  const messages = useQuery({ queryKey: ["channel-messages"], queryFn: listChannelMessages });

  const [channel, setChannel] = useState<ChannelMessageLog["channel"]>("Email");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const sendMutation = useMutation({
    mutationFn: () => sendChannelMessage({ channel, recipient, subject: subject || undefined, body }),
    onSuccess: () => {
      setRecipient("");
      setSubject("");
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["channel-messages"] });
    },
  });
  const errorMessage = sendMutation.error instanceof ApiError ? sendMutation.error.message : undefined;

  return (
    <Card title="Channel Messages">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <form
        className="mb-4 space-y-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          sendMutation.mutate();
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <select value={channel} onChange={(e) => setChannel(e.target.value as ChannelMessageLog["channel"])} className="input">
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Recipient (email/phone)"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="input flex-1"
          />
          {channel === "Email" && (
            <input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="input flex-1" />
          )}
        </div>
        <textarea required placeholder="Message…" value={body} onChange={(e) => setBody(e.target.value)} className="input w-full" rows={2} />
        <button
          type="submit"
          disabled={sendMutation.isPending}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {sendMutation.isPending ? "Sending…" : "Send"}
        </button>
      </form>

      <ul className="space-y-2">
        {messages.data?.map((m) => (
          <li key={m.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex items-center justify-between">
              <span>
                <Badge tone="info">{m.channel}</Badge> {m.recipient}
              </span>
              <span className="flex items-center gap-2">
                <Badge tone={m.status === "Sent" ? "positive" : "negative"}>{m.status}</Badge>
                <span className="text-xs text-ink-faint">{new Date(m.createdAt).toLocaleString("en-IN")}</span>
              </span>
            </div>
            {m.subject && <p className="mt-1 text-xs font-medium">{m.subject}</p>}
            <p className="mt-1 text-xs text-ink-muted">{m.body}</p>
            {m.errorMessage && <p className="mt-1 text-xs text-negative">{m.errorMessage}</p>}
          </li>
        ))}
        {messages.data?.length === 0 && <p className="text-sm text-ink-faint">No messages sent yet.</p>}
      </ul>
    </Card>
  );
}
