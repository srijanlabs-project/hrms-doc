import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, FileText, Paperclip, Search, X } from "lucide-react";
import { ApiError } from "@/lib/api/client";
import { fmtBytes, MAX_RECEIPT_BYTES, prepareReceipt } from "@/features/expenses/receipt";
import { Input } from "@/ui/kit";

/** Shared building blocks for the Help & documents group (helpdesk, grievance, policies, documents, identity). */

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** One human sentence for any failure. 403 gets friendly wording instead of the raw "Forbidden". */
export function errorText(e: unknown, fallback = "Something went wrong. Please try again."): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return "You don't have access to this. If that seems wrong, please contact HR.";
    return e.friendly;
  }
  return e instanceof Error && e.message ? e.message : fallback;
}

/** Server field errors keyed by field (first message wins), with optional renames to our form keys. */
export function fieldErrorsOf(e: unknown, aliases: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  if (e instanceof ApiError) {
    for (const fe of e.payload.fieldErrors ?? []) out[aliases[fe.field] ?? fe.field] ??= fe.message;
  }
  return out;
}

export const asArray = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

/** Label / value row for detail sheets. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 break-words text-right font-medium">{children}</span>
    </div>
  );
}

/** Horizontally scrolling filter chips (the "All | Pending | Approved" pattern from the design language). */
export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="-mx-4 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none]">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} role="tab" aria-selected={on} onClick={() => onChange(o.value)} className="grid h-11 shrink-0 place-items-center px-1">
            <span className={cx("rounded-full px-4 py-1.5 text-[13px] font-medium transition", on ? "bg-brand-600 text-white shadow-sm" : "glass text-ink/75")}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <Input type="search" aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-10" />
    </div>
  );
}

/** Camera / file picker with a preview chip. Compresses large photos, enforces the 10 MB upload limit. */
export function AttachmentField({ file, onChange, accept = "image/*,application/pdf", label = "Attach a file", error }: { file: File | null; onChange: (f: File | null) => void; accept?: string; label?: string; error?: string }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = async (picked: File | undefined) => {
    if (!picked) return;
    const ready = await prepareReceipt(picked);
    if (ready.size > MAX_RECEIPT_BYTES) {
      setLocalError(`That file is ${fmtBytes(ready.size)}; the limit is 10 MB.`);
      return;
    }
    setLocalError(null);
    onChange(ready);
  };

  const shownError = localError ?? error;
  return (
    <div className="space-y-2">
      {file ? (
        <div className="glass flex items-center gap-3 rounded-2xl p-2.5">
          {preview ? <img src={preview} alt="Attachment preview" className="h-12 w-12 rounded-xl object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><FileText size={22} /></span>}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium">{file.name}</p>
            <p className="text-[12px] text-muted">{fmtBytes(file.size)}</p>
          </div>
          <button type="button" aria-label="Remove attachment" onClick={() => onChange(null)} className="grid h-11 w-11 place-items-center rounded-full text-muted active:bg-brand-100/70">
            <X size={20} />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="glass flex h-12 flex-1 items-center gap-2.5 rounded-2xl px-4 text-left text-[15px] font-medium text-brand-800 active:bg-white/90">
            <Paperclip size={18} /> {label}
          </button>
          <button type="button" aria-label="Take a photo" onClick={() => camRef.current?.click()} className="glass grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-brand-800 active:bg-white/90">
            <Camera size={20} />
          </button>
        </div>
      )}
      {shownError && <p className="text-xs text-red-600">{shownError}</p>}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={fileRef} type="file" accept={accept} hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
