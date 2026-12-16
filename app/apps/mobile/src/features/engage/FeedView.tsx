import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, ImagePlus, Megaphone, MessageCircle, PenLine, Send, X } from "lucide-react";
import { api, apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { relativeTime } from "@/lib/format";
import { Avatar, Button, Card, EmptyState, Notice, Sheet, Skeleton, Textarea, useToast } from "@/ui/kit";
import type { FeedComment, FeedPost } from "./types";
import { AuthImage, cx, errMsg, prepareImage, QueryError, useLikedPosts } from "./shared";

const MAX_POST = 2000;
const MAX_COMMENT = 1000;

const feedKey = (communityId: string | null) => ["engage", "feed", communityId ?? "company"] as const;
const fetchFeed = (communityId: string | null) => apiGet<FeedPost[]>(`/experience/feed${communityId ? `?communityId=${communityId}` : ""}`);

const patchPost = (list: FeedPost[] | undefined, id: string, fn: (p: FeedPost) => FeedPost) => list?.map((p) => (p.id === id ? fn(p) : p));

/** Company feed (communityId = null) or a single interest group's feed. */
export function FeedView({ communityId, canPost = true, emptyHint }: { communityId: string | null; canPost?: boolean; emptyHint?: string }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const key = feedKey(communityId);
  const [liked, setLiked] = useLikedPosts(me?.employee.id);
  const [composeOpen, setComposeOpen] = useState(false);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ fileId: string; name: string } | null>(null);

  const q = useQuery({ queryKey: key, queryFn: () => fetchFeed(communityId), refetchOnMount: "always" });

  /** Optimistic heart. The server's {liked} answer is authoritative; the count is recomputed from the pre-tap count. */
  const like = useMutation({
    mutationFn: (id: string) => apiPost<{ liked: boolean }>(`/experience/feed/${id}/like`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<FeedPost[]>(key);
      const before = prev?.find((p) => p.id === id)?._count.likes ?? 0;
      const was = !!liked[id];
      const predicted = !was;
      qc.setQueryData<FeedPost[]>(key, (l) => patchPost(l, id, (p) => ({ ...p, _count: { likes: Math.max(0, before + (predicted ? 1 : -1)) } })));
      setLiked(id, predicted);
      return { prev, was, before };
    },
    onSuccess: (res, id, ctx) => {
      setLiked(id, res.liked);
      qc.setQueryData<FeedPost[]>(key, (l) => patchPost(l, id, (p) => ({ ...p, _count: { likes: Math.max(0, ctx.before + (res.liked ? 1 : -1)) } })));
    },
    onError: (e, id, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      if (ctx) setLiked(id, ctx.was);
      toast.error(errMsg(e));
    },
  });

  if (q.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} what="The feed" />;

  const posts = q.data ?? [];
  return (
    <div className="space-y-3">
      {canPost && (
        <button onClick={() => setComposeOpen(true)} className="glass flex min-h-14 w-full items-center gap-3 rounded-[22px] px-4 py-2.5 text-left active:bg-white/90">
          <Avatar name={me?.employee.name ?? "You"} size={38} />
          <span className="flex-1 text-[15px] text-muted">Share something with the team…</span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100/80 text-brand-700">
            <PenLine size={17} />
          </span>
        </button>
      )}

      {posts.length === 0 ? (
        <EmptyState icon={<Megaphone size={26} />} title="No posts yet" hint={emptyHint ?? "Be the first to share a win, a photo or a thank-you."} action={canPost ? <Button size="sm" onClick={() => setComposeOpen(true)}>Write a post</Button> : undefined} />
      ) : (
        posts.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            liked={!!liked[p.id]}
            likeBusy={like.isPending && like.variables === p.id}
            onLike={() => like.mutate(p.id)}
            onComments={() => setCommentsFor(p.id)}
            onZoom={() => p.file && setZoom({ fileId: p.file.id, name: p.file.originalName })}
          />
        ))
      )}

      <ComposeSheet open={composeOpen} onClose={() => setComposeOpen(false)} communityId={communityId} />
      <CommentsSheet postId={commentsFor} communityId={communityId} onClose={() => setCommentsFor(null)} />
      <Sheet open={!!zoom} onClose={() => setZoom(null)} title={zoom?.name ?? "Picture"}>
        {zoom && <AuthImage fileId={zoom.fileId} alt={zoom.name} className="object-contain" />}
      </Sheet>
    </div>
  );
}

function PostCard({ post, liked, likeBusy, onLike, onComments, onZoom }: { post: FeedPost; liked: boolean; likeBusy: boolean; onLike: () => void; onComments: () => void; onZoom: () => void }) {
  const likes = post._count.likes;
  const last = post.comments[post.comments.length - 1];
  return (
    <Card>
      <article>
        <div className="flex items-center gap-3">
          <Avatar name={post.employee.legalName} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-tight">{post.employee.legalName}</p>
            <p className="text-[12px] text-muted">{relativeTime(post.createdAt)}</p>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>
        {post.file && (
          <div className="mt-3">
            <AuthImage fileId={post.file.id} alt={`Picture shared by ${post.employee.legalName}`} fallbackName={post.file.originalName} onClick={post.file.mimeType.startsWith("image/") ? onZoom : undefined} />
          </div>
        )}
        <div className="-mx-2 mt-2 flex items-center gap-1 border-t border-line/70 pt-1.5">
          <button
            onClick={onLike}
            disabled={likeBusy}
            aria-pressed={liked}
            aria-label={liked ? `Unlike. ${likes} likes` : `Like. ${likes} likes`}
            className={cx("flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition active:scale-95 active:bg-brand-50", liked ? "text-red-500" : "text-ink/70")}
          >
            <Heart size={20} className={cx("transition", liked && "fill-red-500")} />
            {likes > 0 ? likes : "Like"}
          </button>
          <button onClick={onComments} aria-label={`Comments. ${post.comments.length}`} className="flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium text-ink/70 active:bg-brand-50">
            <MessageCircle size={20} />
            {post.comments.length > 0 ? post.comments.length : "Comment"}
          </button>
        </div>
        {last && (
          <button onClick={onComments} className="mt-1 flex w-full items-start gap-2 rounded-xl bg-brand-50/70 px-3 py-2 text-left active:bg-brand-100/60">
            <span className="shrink-0 text-[13px] font-semibold">{last.employee.legalName.split(" ")[0]}</span>
            <span className="line-clamp-1 text-[13px] text-ink/80">{last.body}</span>
          </button>
        )}
      </article>
    </Card>
  );
}

/* ------------------------------- compose ------------------------------- */

function ComposeSheet({ open, onClose, communityId }: { open: boolean; onClose: () => void; communityId: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const uploaded = useRef<{ file: File; id: string } | null>(null);

  const reset = () => {
    if (photo) URL.revokeObjectURL(photo.preview);
    setBody("");
    setPhoto(null);
    uploaded.current = null;
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Please choose a picture.");
    setBusyPhoto(true);
    const ready = await prepareImage(f);
    setBusyPhoto(false);
    if (ready.size > 10 * 1024 * 1024) return toast.error("That picture is too large (max 10 MB).");
    if (photo) URL.revokeObjectURL(photo.preview);
    uploaded.current = null;
    setPhoto({ file: ready, preview: URL.createObjectURL(ready) });
  };

  const post = useMutation({
    mutationFn: async () => {
      let fileId: string | undefined;
      if (photo) {
        if (uploaded.current?.file === photo.file) fileId = uploaded.current.id;
        else {
          const fd = new FormData();
          fd.append("file", photo.file, photo.file.name);
          const stored = await api<{ id: string }>("/files", { method: "POST", body: fd });
          uploaded.current = { file: photo.file, id: stored.id };
          fileId = stored.id;
        }
      }
      return apiPost<FeedPost>("/experience/feed", { body: body.trim(), ...(communityId ? { communityId } : {}), ...(fileId ? { fileId } : {}) });
    },
    onSuccess: () => {
      toast.success("Posted. Your team can see it now.");
      reset();
      onClose();
      void qc.invalidateQueries({ queryKey: feedKey(communityId) });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const trimmed = body.trim();
  const tooLong = body.length > MAX_POST;
  return (
    <Sheet open={open} onClose={post.isPending ? () => undefined : onClose} title="New post">
      <Textarea
        autoFocus
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Celebrate a win, share an update, say thanks…"
        aria-label="Post text"
        className="min-h-36"
      />
      <div className="-mt-2 flex justify-end text-[12px]">
        <span className={tooLong ? "text-red-600" : "text-muted"}>{body.length}/{MAX_POST}</span>
      </div>

      {photo && (
        <div className="relative overflow-hidden rounded-2xl">
          <img src={photo.preview} alt="Selected picture" className="max-h-64 w-full object-cover" />
          <button aria-label="Remove picture" onClick={() => { URL.revokeObjectURL(photo.preview); setPhoto(null); uploaded.current = null; }} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-ink/70 text-white">
            <X size={18} />
          </button>
        </div>
      )}

      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1" loading={busyPhoto} disabled={post.isPending} onClick={() => picker.current?.click()}>
          <ImagePlus size={18} /> {photo ? "Change photo" : "Add photo"}
        </Button>
        <Button className="flex-1" loading={post.isPending} disabled={!trimmed || tooLong} onClick={() => post.mutate()}>
          <Send size={17} /> Post
        </Button>
      </div>
      <Notice>Posts are visible to {communityId ? "everyone, in this group" : "everyone in your company"}. Keep it kind and work-friendly.</Notice>
    </Sheet>
  );
}

/* ------------------------------- comments ------------------------------- */

function CommentsSheet({ postId, communityId, onClose }: { postId: string | null; communityId: string | null; onClose: () => void }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const key = feedKey(communityId);
  const [text, setText] = useState("");
  const post = useQuery({ queryKey: key, queryFn: () => fetchFeed(communityId), enabled: !!postId, select: (l) => l.find((p) => p.id === postId) }).data;

  const add = useMutation({
    mutationFn: (body: string) => apiPost<FeedComment>(`/experience/feed/${postId}/comments`, { body }),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<FeedPost[]>(key);
      const temp: FeedComment = { id: `tmp-${Date.now()}`, postId: postId!, employeeId: me?.employee.id ?? "", body, createdAt: new Date().toISOString(), employee: { id: me?.employee.id ?? "", legalName: me?.employee.name ?? "You" } };
      qc.setQueryData<FeedPost[]>(key, (l) => patchPost(l, postId!, (p) => ({ ...p, comments: [...p.comments, temp] })));
      setText("");
      return { prev, body };
    },
    onError: (e, _b, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      if (ctx) setText(ctx.body);
      toast.error(errMsg(e));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });

  const close = () => {
    setText("");
    onClose();
  };
  const trimmed = text.trim();
  return (
    <Sheet open={!!postId} onClose={close} title="Comments">
      {!post ? (
        <Skeleton className="h-24" />
      ) : (
        <>
          {post.comments.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-muted">No comments yet. Start the conversation.</p>
          ) : (
            <ul className="space-y-3">
              {post.comments.map((c) => (
                <li key={c.id} className="flex gap-2.5">
                  <Avatar name={c.employee.legalName} size={34} />
                  <div className="min-w-0 flex-1 rounded-2xl bg-brand-50/80 px-3.5 py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold">{c.employee.legalName}</span>
                      <span className="shrink-0 text-[11px] text-muted">{relativeTime(c.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[14px] leading-snug">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form
            className="sticky bottom-0 -mx-5 flex items-end gap-2 bg-[#fffcf5] px-5 pb-1 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (trimmed && !add.isPending) add.mutate(trimmed);
            }}
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_COMMENT))}
              rows={1}
              placeholder="Add a comment…"
              aria-label="Add a comment"
              className="max-h-28 min-h-12 flex-1 resize-none rounded-2xl border border-line bg-white/85 px-3.5 py-3 text-[15px] outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
            />
            <button type="submit" aria-label="Send comment" disabled={!trimmed} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white disabled:opacity-40">
              <Send size={18} />
            </button>
          </form>
        </>
      )}
    </Sheet>
  );
}
