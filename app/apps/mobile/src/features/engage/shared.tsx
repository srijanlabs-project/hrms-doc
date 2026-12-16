import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Lock, Paperclip } from "lucide-react";
import { ApiError, apiBlob } from "@/lib/api/client";
import { EmptyState, ErrorState, Skeleton } from "@/ui/kit";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** The most specific human message for an error (field messages beat the generic "fields are invalid"). */
export const errMsg = (e: unknown) => (e as { friendly?: string } | null)?.friendly ?? (e as Error | null)?.message ?? "Please try again.";

export const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403;
export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;
export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404;

/** Error state that degrades gracefully: a 403 is "no access", not "something went wrong". */
export function QueryError({ error, onRetry, what }: { error: unknown; onRetry?: () => void; what: string }) {
  if (isForbidden(error)) {
    return <EmptyState icon={<Lock size={26} />} title={`${what} isn't available to you`} hint="Your role doesn't include this area. Ask HR if you think that's a mistake." />;
  }
  return <ErrorState message={errMsg(error)} onRetry={onRetry} />;
}

/** Small filter pill used inside tabs (a lighter control than the main Segmented). */
export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition",
            value === o.value ? "bg-brand-600 text-white shadow-[0_3px_10px_rgba(107,143,58,0.3)]" : "glass text-ink/75 active:bg-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------- authenticated media --------------------------- */

/**
 * Files live behind the bearer token, so <img src="/files/…"> can't work. Fetches the bytes through the
 * normal client and shows them from an object URL (cached by TanStack so scrolling back is instant).
 */
export function AuthImage({ fileId, alt, className, fallbackName, onClick }: { fileId: string; alt: string; className?: string; fallbackName?: string; onClick?: () => void }) {
  const q = useQuery({ queryKey: ["engage", "file", fileId], queryFn: () => apiBlob(`/files/${fileId}`), staleTime: Infinity, gcTime: 15 * 60_000, retry: 1 });
  const [url, setUrl] = useState<string | null>(null);
  const blob = q.data;
  const isImage = !!blob && blob.type.startsWith("image/");

  useEffect(() => {
    if (!blob || !isImage) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob, isImage]);

  if (q.isLoading) return <Skeleton className="h-52 w-full rounded-2xl" />;
  if (q.isError)
    return (
      <button onClick={() => void q.refetch()} className="flex min-h-11 w-full items-center gap-2 rounded-2xl bg-brand-50/80 px-3.5 py-3 text-left text-[13px] text-muted">
        <ImageOff size={18} className="shrink-0" /> Couldn't load the picture. Tap to retry.
      </button>
    );
  if (blob && !isImage)
    return (
      <div className="flex min-h-11 items-center gap-2 rounded-2xl bg-brand-50/80 px-3.5 py-3 text-[13px] text-ink/80">
        <Paperclip size={16} className="shrink-0 text-brand-700" />
        <span className="truncate">{fallbackName ?? "Attachment"}</span>
        <span className="ml-auto shrink-0 text-muted">View on desktop</span>
      </div>
    );
  if (!url) return <Skeleton className="h-52 w-full rounded-2xl" />;
  const img = <img src={url} alt={alt} loading="lazy" className={cx("w-full rounded-2xl", className ?? "max-h-96 object-cover")} />;
  return onClick ? (
    <button onClick={onClick} aria-label={`Open picture: ${alt}`} className="block w-full overflow-hidden rounded-2xl active:opacity-90">
      {img}
    </button>
  ) : (
    img
  );
}

/** Downscales camera-sized photos before upload (POST /files caps at 10 MB; feeds don't need 12-megapixel originals). */
export async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 700 * 1024) return file;
  try {
    const bitmapUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("unreadable"));
      el.src = bitmapUrl;
    });
    URL.revokeObjectURL(bitmapUrl);
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    if (!out || out.size >= file.size) return file;
    return new File([out], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/* ------------------------------ local like memory ------------------------------ */

/**
 * GET /experience/feed returns only a like COUNT, not whether *I* liked a post. The server's toggle response is
 * authoritative, so we remember what it told us (per employee, on this device) to draw the heart correctly.
 */
const likedKey = (employeeId: string) => `staffsy.engage.liked.${employeeId}`;

export function useLikedPosts(employeeId: string | undefined): readonly [Record<string, boolean>, (postId: string, liked: boolean) => void] {
  const key = likedKey(employeeId ?? "anon");
  const [map, setMap] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const set = useCallback(
    (postId: string, liked: boolean) =>
      setMap((m) => {
        const next = { ...m, [postId]: liked };
        const keys = Object.keys(next);
        // Keep the store small: only the most recent ~300 entries matter.
        if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) delete next[k];
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage full/unavailable — in-memory state still works for this session */
        }
        return next;
      }),
    [key],
  );
  return [map, set] as const;
}

/** Section wrapper that keeps spacing consistent between stacked blocks. */
export const Stack = ({ children }: { children: ReactNode }) => <div className="space-y-3">{children}</div>;

/** Multi-line text that collapses to a few lines with a "Read more" toggle (only when it actually overflows by length). */
export function ClampText({ text, lines = 3, className }: { text: string; lines?: 2 | 3 | 4; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > lines * 48 || text.split("\n").length > lines;
  const clamp = { 2: "line-clamp-2", 3: "line-clamp-3", 4: "line-clamp-4" }[lines];
  return (
    <div className={className}>
      <p className={cx("whitespace-pre-wrap break-words", !open && long && clamp)}>{text}</p>
      {long && (
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-0.5 min-h-11 text-[13px] font-semibold text-brand-700">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

/** Whole IST calendar days from today to the given instant (negative = past). */
export function daysFromToday(iso: string): number {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return Math.round((Date.parse(day(new Date(iso))) - Date.parse(day(new Date()))) / 86_400_000);
}
