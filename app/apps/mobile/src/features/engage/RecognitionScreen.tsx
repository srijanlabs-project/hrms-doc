import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HeartHandshake, Inbox, PartyPopper, Send as SendIcon, Sparkles } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button, EmptyState, Screen, SectionTitle, Segmented, Skeleton } from "@/ui/kit";
import { KudosSheet, RecognitionCard, VALUE_META } from "./recognition-parts";
import { RewardsView } from "./RewardsView";
import { Chips, QueryError } from "./shared";
import { RECOGNITION_VALUES, type Recognition, type RecognitionValue } from "./types";

type Tab = "wall" | "give" | "rewards";
type Mine = "received" | "given";

const useRecognitions = (scope: "feed" | "received" | "given") =>
  useQuery({ queryKey: ["engage", "recognitions", scope], queryFn: () => apiGet<Recognition[]>(`/experience/recognitions/${scope}`), refetchOnMount: "always" });

export function RecognitionScreen() {
  const [tab, setTab] = useState<Tab>("wall");
  const [kudos, setKudos] = useState<{ open: boolean; value?: RecognitionValue }>({ open: false });
  const openKudos = (value?: RecognitionValue) => setKudos({ open: true, value });

  return (
    <Screen title="Recognition & rewards" back>
      <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: "wall", label: "Wall" }, { value: "give", label: "Give" }, { value: "rewards", label: "Rewards" }]} />
      {tab === "wall" && <Wall onGive={() => setTab("give")} />}
      {tab === "give" && <Give onPick={openKudos} />}
      {tab === "rewards" && <RewardsView onGiveKudos={() => openKudos()} />}
      <KudosSheet open={kudos.open} initialValue={kudos.value} onClose={() => setKudos({ open: false })} />
    </Screen>
  );
}

function Wall({ onGive }: { onGive: () => void }) {
  const { me } = useAuth();
  const q = useRecognitions("feed");
  return (
    <div className="space-y-3">
      <button onClick={onGive} className="glass flex min-h-14 w-full items-center gap-3 rounded-[22px] px-4 py-2.5 text-left active:bg-white/90">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-300 to-brand-600 text-white">
          <HeartHandshake size={20} />
        </span>
        <span className="flex-1 text-[15px] font-medium">Recognise a teammate</span>
        <span className="text-[13px] font-semibold text-brand-700">Give kudos</span>
      </button>
      {q.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : q.isError ? (
        <QueryError error={q.error} onRetry={() => void q.refetch()} what="The recognition wall" />
      ) : !q.data?.length ? (
        <EmptyState icon={<Sparkles size={26} />} title="The wall is waiting for its first kudos" hint="A quick thank-you goes a long way. Be the one who starts it." action={<Button size="sm" onClick={onGive}>Give kudos</Button>} />
      ) : (
        q.data.map((r) => <RecognitionCard key={r.id} r={r} meId={me?.employee.id} />)
      )}
    </div>
  );
}

function Give({ onPick }: { onPick: (v?: RecognitionValue) => void }) {
  const { me } = useAuth();
  const [mine, setMine] = useState<Mine>("received");
  const received = useRecognitions("received");
  const given = useRecognitions("given");
  const list = mine === "received" ? received : given;

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7ba044] via-brand-600 to-brand-800 p-5 text-white shadow-[0_10px_28px_rgba(63,90,34,0.3)]">
        <PartyPopper size={96} className="absolute -right-3 -top-3 rotate-12 text-white/10" aria-hidden />
        <h2 className="text-[20px] font-bold leading-tight">Make someone's day</h2>
        <p className="mt-1 max-w-64 text-[13px] text-white/85">Pick what you're thankful for, choose a colleague and say it in a line or two.</p>
        <Button variant="secondary" className="mt-4 !bg-white !text-brand-800" onClick={() => onPick()}>
          <SendIcon size={17} /> Give kudos
        </Button>
      </div>

      <SectionTitle>Recognise for…</SectionTitle>
      <div className="grid grid-cols-2 gap-2.5">
        {RECOGNITION_VALUES.map((v) => {
          const { icon: Icon, blurb } = VALUE_META[v];
          return (
            <button key={v} onClick={() => onPick(v)} className="glass flex min-h-[88px] flex-col items-start justify-between rounded-[20px] p-3.5 text-left active:bg-white/90">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100/80 text-brand-700">
                <Icon size={18} />
              </span>
              <span>
                <span className="block text-[14px] font-semibold leading-tight">{v}</span>
                <span className="block text-[11px] text-muted">{blurb}</span>
              </span>
            </button>
          );
        })}
      </div>

      <SectionTitle>Your kudos</SectionTitle>
      <Chips<Mine>
        value={mine}
        onChange={setMine}
        options={[
          { value: "received", label: `Received${received.data ? ` · ${received.data.length}` : ""}` },
          { value: "given", label: `Given${given.data ? ` · ${given.data.length}` : ""}` },
        ]}
      />
      {list.isLoading ? (
        <Skeleton className="h-32" />
      ) : list.isError ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} what="Your kudos" />
      ) : !list.data?.length ? (
        mine === "received" ? (
          <EmptyState icon={<Inbox size={26} />} title="No kudos received yet" hint="When a teammate recognises you, it lands here, and you earn points." />
        ) : (
          <EmptyState icon={<SendIcon size={26} />} title="You haven't given any kudos yet" hint="Thank someone today. It takes under a minute." action={<Button size="sm" onClick={() => onPick()}>Give kudos</Button>} />
        )
      ) : (
        list.data.map((r) => <RecognitionCard key={r.id} r={r} meId={me?.employee.id} />)
      )}
    </div>
  );
}
