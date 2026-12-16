import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Cake, Gem, PartyPopper, PlayCircle, Sparkles, Trophy } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDateShort } from "@/lib/format";
import { Avatar, Card, EmptyState, SectionTitle, Skeleton } from "@/ui/kit";
import { AuthImage, Chips, ClampText, cx, daysFromToday, QueryError } from "./shared";
import type { CultureItem, Milestone } from "./types";

const dayLabel = (iso: string) => {
  const d = daysFromToday(iso);
  return d === 0 ? "Today" : d === -1 ? "Yesterday" : fmtDateShort(iso);
};

export function CelebrationsView() {
  return (
    <div className="space-y-3">
      <Milestones />
      <OurCulture />
    </div>
  );
}

/* ------------------------------- milestones ------------------------------- */

function Milestones() {
  const { me } = useAuth();
  const q = useQuery({ queryKey: ["engage", "milestones"], queryFn: () => apiGet<Milestone[]>("/experience/milestones/recent"), refetchOnMount: "always" });
  // Newest first; `celebratedOn` is a UTC date, so compare on the date part only.
  const items = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.celebratedOn.localeCompare(a.celebratedOn)), [q.data]);

  if (q.isLoading) return <Skeleton className="h-28" />;
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} what="Celebrations" />;
  if (!items.length)
    return <EmptyState icon={<PartyPopper size={26} />} title="No celebrations lately" hint="Birthdays and work anniversaries from the last 30 days will pop up here. Something to look forward to." />;

  return (
    <>
      <SectionTitle>Recent milestones</SectionTitle>
      {items.map((m) => {
        const today = daysFromToday(m.celebratedOn) === 0;
        const isBirthday = m.milestoneType === "Birthday";
        const Icon = isBirthday ? Cake : m.milestoneYears && m.milestoneYears >= 5 ? Trophy : Gem;
        const you = m.employee.id === me?.employee.id;
        const first = m.employee.legalName.split(" ")[0];
        const detail = isBirthday ? "Birthday" : `${m.milestoneYears ?? 1} ${m.milestoneYears === 1 ? "year" : "years"} with the company`;
        return (
          <div key={m.id} className={cx("relative overflow-hidden rounded-[22px] p-4", today ? "bg-gradient-to-br from-[#7ba044] to-brand-700 text-white shadow-[0_8px_22px_rgba(63,90,34,0.28)]" : "glass")}>
            {today && <PartyPopper size={84} className="absolute -right-3 -top-3 rotate-12 text-white/10" aria-hidden />}
            <div className="relative flex items-center gap-3">
              <div className="relative shrink-0">
                <Avatar name={m.employee.legalName} size={46} />
                <span className={cx("absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full ring-2", today ? "bg-white text-brand-700 ring-brand-600" : "bg-brand-600 text-white ring-white")}>
                  <Icon size={13} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold leading-tight">{you ? `${m.employee.legalName} (you)` : m.employee.legalName}</p>
                <p className={cx("text-[13px]", today ? "text-white/85" : "text-muted")}>{detail}</p>
              </div>
              <span className={cx("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold", today ? "bg-white/25 text-white" : "bg-brand-100 text-brand-800")}>{dayLabel(m.celebratedOn)}</span>
            </div>
            <p className={cx("relative mt-2.5 text-[14px] leading-snug", today ? "text-white/95" : "text-ink/80")}>{you ? `${m.message.replace(/!$/, "")}, ${first}! 🎉` : m.message}</p>
          </div>
        );
      })}
    </>
  );
}

/* ------------------------------ culture library ------------------------------ */

const CATEGORY_LABEL: Record<string, string> = { Value: "Values", Story: "Stories", Photo: "Photos", Video: "Videos" };

function OurCulture() {
  const q = useQuery({ queryKey: ["engage", "culture"], queryFn: () => apiGet<CultureItem[]>("/experience/culture-library"), staleTime: 5 * 60_000 });
  const [cat, setCat] = useState("all");
  const categories = useMemo(() => [...new Set((q.data ?? []).map((i) => i.category))], [q.data]);
  const visible = (q.data ?? []).filter((i) => cat === "all" || i.category === cat);

  return (
    <>
      <SectionTitle>Our culture</SectionTitle>
      {q.isLoading ? (
        <Skeleton className="h-28" />
      ) : q.isError ? (
        <QueryError error={q.error} onRetry={() => void q.refetch()} what="Our culture" />
      ) : !q.data?.length ? (
        <EmptyState icon={<BookOpen size={26} />} title="Our story is being written" hint="The values, stories and photos that define how we work will live here." />
      ) : (
        <>
          {categories.length > 1 && <Chips value={cat} onChange={setCat} options={[{ value: "all", label: "All" }, ...categories.map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))]} />}
          {visible.map((i) => (
            <CultureCard key={i.id} item={i} />
          ))}
        </>
      )}
    </>
  );
}

function CultureCard({ item }: { item: CultureItem }) {
  const Icon = item.category === "Value" ? Sparkles : item.category === "Video" ? PlayCircle : BookOpen;
  return (
    <Card>
      <article>
        <div className="flex items-center gap-3">
          <div className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", item.category === "Value" ? "bg-gradient-to-br from-brand-300 to-brand-600 text-white" : "bg-brand-100/80 text-brand-700")}>
            <Icon size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold leading-tight">{item.title}</h3>
            <p className="text-[12px] text-muted">{CATEGORY_LABEL[item.category]?.replace(/s$/, "") ?? item.category}</p>
          </div>
        </div>
        {item.body && <ClampText text={item.body} lines={4} className="mt-2.5 text-[14px] leading-relaxed text-ink/85" />}
        {item.fileId && item.category === "Video" && (
          <p className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-[12px] text-muted">
            <PlayCircle size={14} /> Video — watch it on desktop
          </p>
        )}
        {item.fileId && item.category !== "Video" && (
          <div className="mt-3">
            <AuthImage fileId={item.fileId} alt={item.title} fallbackName={item.title} />
          </div>
        )}
      </article>
    </Card>
  );
}
