import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquareHeart, Sparkles, TrendingUp } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, Notice, SectionTitle, Sheet, Textarea } from "@/ui/kit";
import { ErrorNotice, QueryView, RATING_LABELS, RatingPicker, retryUnlessForbidden, Stars, useAction } from "./shared";
import type { FeedbackPendingRequest, FeedbackSummary } from "./types";

export const REQUESTS_KEY = ["growth", "360", "requests"];
const SUMMARY_KEY = ["growth", "360", "summary"];

export const useFeedbackRequests = () =>
  useQuery({ queryKey: REQUESTS_KEY, queryFn: () => apiGet<FeedbackPendingRequest[]>("/performance/360/my-requests"), retry: retryUnlessForbidden });

const CATEGORY: Record<string, string> = { Manager: "As their manager", Peer: "As a peer", DirectReport: "As their report", Self: "Self" };

function RespondBody({ req, onClose }: { req: FeedbackPendingRequest; onClose: () => void }) {
  const [rating, setRating] = useState<number | null>(null);
  const [strengths, setStrengths] = useState("");
  const [dev, setDev] = useState("");
  const [touched, setTouched] = useState(false);
  const name = req.campaign.subjectEmployee.legalName;

  const send = useAction(
    (v: { rating: number; strengths: string; developmentAreas: string }) =>
      apiPost(`/performance/360/raters/${req.id}/respond`, { rating: v.rating, ...(v.strengths ? { strengths: v.strengths } : {}), ...(v.developmentAreas ? { developmentAreas: v.developmentAreas } : {}) }),
    { invalidate: [REQUESTS_KEY, SUMMARY_KEY], success: "Feedback sent — thank you!", inline: true, onDone: onClose },
  );

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-brand-50/90 p-3">
        <Avatar name={name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{name}</p>
          <p className="text-[13px] text-muted">
            {req.campaign.cycleYear} cycle · {CATEGORY[req.category] ?? req.category}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[13px] font-medium text-ink/80">Overall, how would you rate their contribution?</p>
        <RatingPicker value={rating} onChange={setRating} />
        {touched && !rating && <p className="text-xs text-red-600">Please choose a rating.</p>}
      </div>
      <Field label="What are they great at? (optional)" hint={`${strengths.length}/1000`}>
        <Textarea value={strengths} maxLength={1000} onChange={(e) => setStrengths(e.target.value)} placeholder="Strengths to keep doing…" />
      </Field>
      <Field label="Where could they grow? (optional)" hint={`${dev.length}/1000`}>
        <Textarea value={dev} maxLength={1000} onChange={(e) => setDev(e.target.value)} placeholder="One or two constructive suggestions…" />
      </Field>
      <Notice>Your response is combined into a summary — {name.split(" ")[0]} won't see your name next to it.</Notice>
      <ErrorNotice error={send.error} />
      <Button
        block
        loading={send.isPending}
        onClick={() => {
          setTouched(true);
          if (rating) send.mutate({ rating, strengths: strengths.trim(), developmentAreas: dev.trim() });
        }}
      >
        Send feedback
      </Button>
    </>
  );
}

function RespondSheet({ req, onClose }: { req: FeedbackPendingRequest | null; onClose: () => void }) {
  return (
    <Sheet open={!!req} onClose={onClose} title="Give feedback">
      {req && <RespondBody key={req.id} req={req} onClose={onClose} />}
    </Sheet>
  );
}

function SummaryCard({ s }: { s: FeedbackSummary }) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[16px] font-semibold">{s.cycleYear} feedback</p>
          <p className="text-[12px] text-muted">
            {s.responseCount} {s.responseCount === 1 ? "response" : "responses"}
            {s.closedAt ? ` · closed ${fmtDate(s.closedAt, { day: "numeric", month: "short" })}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[28px] font-bold leading-none tracking-tight text-brand-800">{s.averageRating !== null ? s.averageRating.toFixed(1) : "—"}</p>
          <div className="mt-1 flex justify-end">
            <Stars value={s.averageRating} size={14} />
          </div>
        </div>
      </div>
      {s.averageRating !== null && <p className="mt-1 text-[12px] font-medium text-brand-800">{RATING_LABELS[Math.round(s.averageRating)]}</p>}
      {s.strengths.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-800">
            <Sparkles size={15} /> Strengths
          </p>
          {s.strengths.map((t, i) => (
            <p key={i} className="rounded-xl bg-brand-50/90 px-3 py-2 text-[13px] leading-snug">
              {t}
            </p>
          ))}
        </div>
      )}
      {s.developmentAreas.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#8a5a0b]">
            <TrendingUp size={15} /> Ways to grow
          </p>
          {s.developmentAreas.map((t, i) => (
            <p key={i} className="rounded-xl bg-[#fcebc8]/60 px-3 py-2 text-[13px] leading-snug">
              {t}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}

export function FeedbackPanel() {
  const requests = useFeedbackRequests();
  const summary = useQuery({ queryKey: SUMMARY_KEY, queryFn: () => apiGet<FeedbackSummary[]>("/performance/360/my-summary"), retry: retryUnlessForbidden });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <SectionTitle>Feedback requested from you</SectionTitle>
      <QueryView q={requests} rows={2} rowClass="h-20">
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState icon={<MessageSquareHeart size={26} />} title="You're all caught up" hint="When a colleague nominates you for 360 feedback, it'll show up here." />
            </Card>
          ) : (
            <>
              {list.map((r) => (
                <Card key={r.id} onClick={() => setOpenId(r.id)}>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.campaign.subjectEmployee.legalName} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{r.campaign.subjectEmployee.legalName}</p>
                      <p className="text-[13px] text-muted">
                        {r.campaign.cycleYear} · {CATEGORY[r.category] ?? r.category}
                      </p>
                    </div>
                    <Badge tone="amber">Give feedback</Badge>
                  </div>
                </Card>
              ))}
              <RespondSheet req={list.find((r) => r.id === openId) ?? null} onClose={() => setOpenId(null)} />
            </>
          )
        }
      </QueryView>

      <SectionTitle>Your 360 summary</SectionTitle>
      <QueryView q={summary} rows={1} rowClass="h-40">
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState icon={<Sparkles size={26} />} title="No feedback released yet" hint="Once a 360 round closes, your combined feedback appears here." />
            </Card>
          ) : (
            list.map((s) => <SummaryCard key={s.id} s={s} />)
          )
        }
      </QueryView>
    </>
  );
}
