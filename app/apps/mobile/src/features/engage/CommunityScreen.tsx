import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Check, GraduationCap, HandHeart, HeartPulse, Palette, Plus, Trophy, UsersRound, type LucideIcon } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet, apiPost } from "@/lib/api/client";
import { Badge, Button, Card, EmptyState, Screen, SectionTitle, Segmented, Skeleton, useToast } from "@/ui/kit";
import { FeedView } from "./FeedView";
import { cx, errMsg, isConflict, isNotFound, QueryError } from "./shared";
import type { Community } from "./types";

const CATEGORY_ICON: Record<string, LucideIcon> = {
  Sports: Trophy,
  Hobby: Palette,
  Wellness: HeartPulse,
  Learning: GraduationCap,
  Volunteering: HandHeart,
};
const iconFor = (category: string): LucideIcon => CATEGORY_ICON[category] ?? UsersRound;

const COMMUNITIES_KEY = ["engage", "communities"] as const;

/** Join / leave with an optimistic flip. 409 ("already joined") and 404 ("not a member") just mean we were already in sync. */
function useMembership() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, join }: { id: string; join: boolean }) => apiPost(`/experience/communities/${id}/${join ? "join" : "leave"}`),
    onMutate: async ({ id, join }) => {
      await qc.cancelQueries({ queryKey: COMMUNITIES_KEY });
      const prev = qc.getQueryData<Community[]>(COMMUNITIES_KEY);
      qc.setQueryData<Community[]>(COMMUNITIES_KEY, (l) => l?.map((c) => (c.id === id ? { ...c, isMember: join, _count: { memberships: Math.max(0, c._count.memberships + (join ? 1 : -1)) } } : c)));
      return { prev };
    },
    onSuccess: (_d, { join }) => toast.success(join ? "You joined the group" : "You left the group"),
    onError: (e, { join }, ctx) => {
      if ((join && isConflict(e)) || (!join && isNotFound(e))) return; // already in the desired state — keep the optimistic result
      if (ctx?.prev) qc.setQueryData(COMMUNITIES_KEY, ctx.prev);
      toast.error(errMsg(e));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: COMMUNITIES_KEY }),
  });
}

export function CommunityScreen() {
  const [params, setParams] = useSearchParams();
  const groupId = params.get("group");
  const [tab, setTab] = useState<"feed" | "groups">(groupId ? "groups" : "feed");

  const communities = useQuery({ queryKey: COMMUNITIES_KEY, queryFn: () => apiGet<Community[]>("/experience/communities"), enabled: tab === "groups" || !!groupId });
  const group = groupId ? communities.data?.find((c) => c.id === groupId) : undefined;
  const membership = useMembership();

  return (
    <Screen title={groupId ? (group?.name ?? "Group") : "Community"} subtitle={groupId && group ? `${group._count.memberships} ${group._count.memberships === 1 ? "member" : "members"}` : undefined} back>
      {groupId ? (
        communities.isLoading ? (
          <Skeleton className="h-32" />
        ) : communities.isError ? (
          <QueryError error={communities.error} onRetry={() => void communities.refetch()} what="Groups" />
        ) : !group ? (
          <EmptyState icon={<UsersRound size={26} />} title="Group not found" hint="It may have been archived." action={<Button size="sm" variant="secondary" onClick={() => setParams({})}>All groups</Button>} />
        ) : (
          <>
            <GroupHeader group={group} busy={membership.isPending && membership.variables?.id === group.id} onToggle={() => membership.mutate({ id: group.id, join: !group.isMember })} />
            <FeedView communityId={group.id} canPost={group.isMember} emptyHint={group.isMember ? "Start the conversation in your group." : "Join the group to post here."} />
          </>
        )
      ) : (
        <>
          <Segmented<"feed" | "groups"> value={tab} onChange={setTab} options={[{ value: "feed", label: "Feed" }, { value: "groups", label: "Groups" }]} />
          {tab === "feed" ? (
            <FeedView communityId={null} />
          ) : (
            <Groups query={communities} membership={membership} onOpen={(id) => setParams({ group: id })} />
          )}
        </>
      )}
    </Screen>
  );
}

function JoinButton({ joined, busy, onClick, name }: { joined: boolean; busy: boolean; onClick: () => void; name: string }) {
  return (
    <Button
      size="sm"
      variant={joined ? "outline" : "primary"}
      loading={busy}
      onClick={onClick}
      aria-label={joined ? `Leave ${name}` : `Join ${name}`}
      className={cx("!h-11 min-w-24 !rounded-full", joined && "!border-brand-600 !text-brand-800")}
    >
      {joined ? <><Check size={15} /> Joined</> : <><Plus size={15} /> Join</>}
    </Button>
  );
}

function GroupHeader({ group, busy, onToggle }: { group: Community; busy: boolean; onToggle: () => void }) {
  const Icon = iconFor(group.category);
  return (
    <Card>
      <div className="flex items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-300 to-brand-600 text-white">
          <Icon size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <Badge tone="green">{group.category}</Badge>
          {group.description && <p className="mt-1.5 text-[14px] leading-snug text-ink/80">{group.description}</p>}
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <JoinButton joined={group.isMember} busy={busy} onClick={onToggle} name={group.name} />
      </div>
    </Card>
  );
}

function Groups({ query, membership, onOpen }: { query: UseQueryResult<Community[]>; membership: ReturnType<typeof useMembership>; onOpen: (id: string) => void }) {
  const { mine, others } = useMemo(() => {
    const all = query.data ?? [];
    return { mine: all.filter((c) => c.isMember), others: all.filter((c) => !c.isMember) };
  }, [query.data]);

  if (query.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} what="Groups" />;
  if (!query.data?.length) return <EmptyState icon={<UsersRound size={26} />} title="No groups yet" hint="Interest groups — running club, book club, volunteering — will appear here once HR creates them." />;

  const renderCard = (c: Community) => {
    const Icon = iconFor(c.category);
    return (
      <div key={c.id} className="glass rounded-[22px] p-4">
        <button onClick={() => onOpen(c.id)} className="flex w-full items-start gap-3 text-left" aria-label={`Open ${c.name}`}>
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">
            <Icon size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold leading-tight">{c.name}</p>
            <p className="text-[12px] text-muted">
              {c.category} · {c._count.memberships} {c._count.memberships === 1 ? "member" : "members"}
            </p>
            {c.description && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/75">{c.description}</p>}
          </div>
        </button>
        <div className="mt-3 flex items-center justify-between">
          <button onClick={() => onOpen(c.id)} className="min-h-11 pr-3 text-[13px] font-semibold text-brand-700">View posts</button>
          <JoinButton joined={c.isMember} busy={membership.isPending && membership.variables?.id === c.id} onClick={() => membership.mutate({ id: c.id, join: !c.isMember })} name={c.name} />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {mine.length > 0 && (
        <>
          <SectionTitle>Your groups</SectionTitle>
          {mine.map(renderCard)}
        </>
      )}
      {others.length > 0 && (
        <>
          <SectionTitle>{mine.length ? "Discover more" : "Find your people"}</SectionTitle>
          {others.map(renderCard)}
        </>
      )}
    </div>
  );
}
