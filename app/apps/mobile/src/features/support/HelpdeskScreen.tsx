import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Headset, LifeBuoy, Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { fmtDate, relativeTime } from "@/lib/format";
import { Badge, Button, EmptyState, ErrorState, ListCard, ListRow, LoadingList, Screen, Segmented, SectionTitle, Sheet } from "@/ui/kit";
import { Chips, SearchField, asArray, errorText } from "./support-kit";
import { QUEUES, preview, queueLabel, slaTag, statusLabel, statusTone, type Article, type Ticket } from "./helpdesk-model";
import { RaiseTicketSheet, TICKETS_KEY, TicketDetailSheet } from "./HelpdeskSheets";

type Tab = "tickets" | "articles";

function TicketRow({ t, onOpen }: { t: Ticket; onOpen: () => void }) {
  const sla = slaTag(t);
  return (
    <ListRow
      icon={<LifeBuoy size={18} />}
      title={t.subject}
      subtitle={`${queueLabel(t.queue)} · ${t.category} · ${relativeTime(t.createdAt)}`}
      meta={
        <div className="flex flex-col items-end gap-1">
          <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
          {sla && <span className={`text-[11px] font-medium ${sla.tone === "red" ? "text-red-600" : sla.tone === "amber" ? "text-[#8a5a0b]" : "text-muted"}`}>{sla.label}</span>}
        </div>
      }
      onClick={onOpen}
    />
  );
}

export function HelpdeskScreen() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "articles" ? "articles" : "tickets";
  const setTab = (t: Tab) => setParams(t === "articles" ? { tab: "articles" } : {}, { replace: true });

  const [raiseOpen, setRaiseOpen] = useState(false);
  const [fromArticle, setFromArticle] = useState<Article | null>(null);
  const [openTicket, setOpenTicket] = useState<Ticket | null>(null);
  const [article, setArticle] = useState<Article | null>(null);
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState<"all" | string>("all");

  const tickets = useQuery({ queryKey: TICKETS_KEY, queryFn: () => apiGet<Ticket[]>("/helpdesk/tickets/my"), refetchOnMount: "always" });
  const articles = useQuery({ queryKey: ["support", "articles"], queryFn: () => apiGet<Article[]>("/helpdesk/knowledge-articles"), enabled: tab === "articles" });

  const sorted = useMemo(() => [...asArray(tickets.data)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [tickets.data]);
  const active = sorted.filter((t) => t.status !== "Resolved" && t.status !== "Closed");
  const done = sorted.filter((t) => t.status === "Resolved" || t.status === "Closed");
  // Resolved tickets wait on the employee (close / rate), so they count as "needs you" in the badge.
  const needsYou = sorted.filter((t) => t.status === "Resolved").length;

  const shownArticles = useMemo(() => {
    const term = search.trim().toLowerCase();
    return asArray(articles.data)
      .filter((a) => (queue === "all" || a.queue === queue) && (!term || a.title.toLowerCase().includes(term) || a.body.toLowerCase().includes(term)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [articles.data, search, queue]);

  const raise = (from: Article | null) => {
    setFromArticle(from);
    setRaiseOpen(true);
  };

  return (
    <Screen title="Helpdesk" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "tickets", label: "My tickets", badge: needsYou },
          { value: "articles", label: "Help articles" },
        ]}
      />

      {tab === "tickets" ? (
        <>
          <Button block onClick={() => raise(null)}><Plus size={18} /> Raise a ticket</Button>
          {tickets.isLoading ? (
            <LoadingList rows={4} />
          ) : tickets.isError ? (
            <ErrorState message={errorText(tickets.error)} onRetry={() => void tickets.refetch()} />
          ) : sorted.length === 0 ? (
            <EmptyState icon={<Headset size={26} />} title="No tickets yet" hint="Something broken or unclear? Raise a ticket and the right team will pick it up. Quick answers may be in Help articles." action={<Button variant="secondary" size="sm" onClick={() => setTab("articles")}>Browse help articles</Button>} />
          ) : (
            <>
              {active.length > 0 && (
                <>
                  <SectionTitle>In progress ({active.length})</SectionTitle>
                  <ListCard>{active.map((t) => <TicketRow key={t.id} t={t} onOpen={() => setOpenTicket(t)} />)}</ListCard>
                </>
              )}
              {done.length > 0 && (
                <>
                  <SectionTitle>Resolved &amp; closed ({done.length})</SectionTitle>
                  <ListCard>{done.map((t) => <TicketRow key={t.id} t={t} onOpen={() => setOpenTicket(t)} />)}</ListCard>
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search help articles" />
          <Chips value={queue} onChange={setQueue} options={[{ value: "all", label: "All" }, ...QUEUES.map((q) => ({ value: q.value as string, label: q.label }))]} />
          {articles.isLoading ? (
            <LoadingList rows={4} />
          ) : articles.isError ? (
            <ErrorState message={errorText(articles.error)} onRetry={() => void articles.refetch()} />
          ) : shownArticles.length === 0 ? (
            <EmptyState
              icon={search || queue !== "all" ? <Search size={26} /> : <BookOpen size={26} />}
              title={search || queue !== "all" ? "No matching articles" : "No help articles yet"}
              hint={search || queue !== "all" ? "Try different words, or raise a ticket and we'll help directly." : "Your company hasn't published any yet. You can still raise a ticket."}
              action={<Button variant="secondary" size="sm" onClick={() => { setTab("tickets"); raise(null); }}>Raise a ticket</Button>}
            />
          ) : (
            <ListCard>
              {shownArticles.map((a) => (
                <ListRow key={a.id} icon={<BookOpen size={18} />} title={a.title} subtitle={preview(a.body)} meta={<Badge tone="gray">{queueLabel(a.queue)}</Badge>} onClick={() => setArticle(a)} />
              ))}
            </ListCard>
          )}
        </>
      )}

      <RaiseTicketSheet open={raiseOpen} onClose={() => setRaiseOpen(false)} fromArticle={fromArticle} onCreated={(t) => { setTab("tickets"); setOpenTicket(t); }} />
      <TicketDetailSheet ticket={openTicket} onClose={() => setOpenTicket(null)} />

      <Sheet open={!!article} onClose={() => setArticle(null)} title={article?.title ?? ""}>
        {article && (
          <>
            <div className="flex items-center gap-2"><Badge tone="green">{queueLabel(article.queue)}</Badge><span className="text-[12px] text-muted">Updated {fmtDate(article.updatedAt)}</span></div>
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{article.body}</p>
            <div className="rounded-2xl bg-brand-50/80 p-4 text-center">
              <p className="text-[14px] font-medium">Still need help?</p>
              <Button className="mt-2" variant="secondary" size="sm" onClick={() => { const a = article; setArticle(null); setTab("tickets"); raise(a); }}>Raise a ticket</Button>
            </div>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
