import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { initials } from "@/lib/format";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ------------------------------ layout ------------------------------ */

/** Page wrapper: optional top bar, scrollable body, room for the tab bar. */
export function Screen({ title, back, right, children, subtitle, bare }: { title?: string; subtitle?: string; back?: boolean; right?: ReactNode; children: ReactNode; bare?: boolean }) {
  const nav = useNavigate();
  return (
    <div className="flex h-full flex-col">
      {title !== undefined && (
        <header className="pt-safe sticky top-0 z-20 bg-[rgba(255,249,239,0.55)] backdrop-blur-md">
          <div className="flex h-14 items-center gap-1 px-2">
            {back ? (
              <button aria-label="Back" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70">
                <ChevronLeft size={24} />
              </button>
            ) : (
              <div className="w-2" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[19px] font-semibold leading-tight tracking-tight">{title}</h1>
              {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
            </div>
            {right}
          </div>
        </header>
      )}
      <main className={cx("flex-1 overflow-y-auto overscroll-contain", !bare && "space-y-3 px-4 pb-6 pt-4")}>{children}</main>
    </div>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} className={cx("glass block w-full rounded-[22px] p-4 text-left", onClick && "active:bg-white/90", className)}>
      {children}
    </Comp>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pt-2">
      <h2 className="text-[15px] font-semibold tracking-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** Tappable row with optional icon / meta / chevron — the workhorse of list screens. */
export function ListRow({ icon, title, subtitle, meta, onClick, chevron = true, danger }: { icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; meta?: ReactNode; onClick?: () => void; chevron?: boolean; danger?: boolean }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} className={cx("flex w-full items-center gap-3 px-4 py-3 text-left", onClick && "active:bg-brand-50/80")}>
      {icon && <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl", danger ? "bg-red-50 text-red-600" : "bg-brand-100/70 text-brand-700")}>{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className={cx("truncate text-[15px] font-medium", danger && "text-red-600")}>{title}</div>
        {subtitle && <div className="truncate text-[13px] text-muted">{subtitle}</div>}
      </div>
      {meta}
      {onClick && chevron && <ChevronRight size={18} className="shrink-0 text-slate-300" />}
    </Comp>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">{children}</div>;
}

/* ----------------------------- controls ----------------------------- */

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "success";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white shadow-[0_6px_16px_rgba(107,143,58,0.35)] active:brightness-95 disabled:from-brand-200 disabled:to-brand-200 disabled:shadow-none",
  secondary: "bg-brand-100 text-brand-800 active:bg-brand-200 disabled:opacity-50",
  outline: "border border-ink/70 bg-white/60 text-ink active:bg-white disabled:opacity-50",
  ghost: "bg-transparent text-brand-700 underline underline-offset-4 active:bg-brand-50 disabled:opacity-50",
  danger: "bg-red-600 text-white active:bg-red-700 disabled:bg-red-200",
  success: "bg-brand-600 text-white active:bg-brand-700 disabled:bg-brand-200",
};

export function Button({ variant = "primary", loading, block, size = "md", className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; block?: boolean; size?: "md" | "sm" }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx("inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition", size === "md" ? "h-12 px-5 text-[15px]" : "h-9 rounded-xl px-3.5 text-[13px]", block && "w-full", VARIANTS[variant], className)}
    >
      {loading && <Loader2 size={18} className="animate-spin" />}
      {children}
    </button>
  );
}

const FIELD = "w-full rounded-2xl border border-line bg-white/85 px-3.5 text-[15px] text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-100 disabled:bg-slate-100 disabled:text-muted";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-medium text-ink/80">{label}</span>
      {children}
      {error ? <span className="block text-xs text-red-600">{error}</span> : hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(FIELD, "h-12", p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(FIELD, "h-12 appearance-none", p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(FIELD, "min-h-24 py-3", p.className)} />;

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; badge?: number }[] }) {
  return (
    <div className="glass flex overflow-x-auto rounded-full p-1" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)} className={cx("flex h-9 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition", value === o.value ? "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white shadow-[0_3px_10px_rgba(107,143,58,0.35)]" : "text-ink/70")}>
          {o.label}
          {!!o.badge && <span className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px]", value === o.value ? "bg-white/90 text-brand-800" : "bg-brand-600 text-white")}>{o.badge}</span>}
        </button>
      ))}
    </div>
  );
}

const TONES = {
  green: "bg-brand-100 text-brand-800",
  amber: "bg-[#fcebc8] text-[#8a5a0b]",
  red: "bg-red-100 text-red-700",
  blue: "bg-[#dcebfa] text-[#2a62a0]",
  gray: "bg-slate-100 text-slate-600",
};
export const Badge = ({ tone = "gray", children }: { tone?: keyof typeof TONES; children: ReactNode }) => (
  <span className={cx("inline-flex items-center rounded-full px-3 py-1 text-[12px] font-medium", TONES[tone])}>{children}</span>
);

/** Maps the statuses used across leave/expense/travel/etc. onto badge tones. */
export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  const tone = /approved|paid|present|completed|active|processed/.test(s) ? "green" : /reject|cancel|absent|declin|failed/.test(s) ? "red" : /progress|processing/.test(s) ? "blue" : /pending|submitted|review|half/.test(s) ? "amber" : "gray";
  return <Badge tone={tone}>{status}</Badge>;
}

export const Avatar = ({ name, size = 40 }: { name: string; size?: number }) => (
  <div style={{ width: size, height: size, fontSize: size * 0.38 }} className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-300 to-brand-600 font-semibold text-white ring-2 ring-white">
    {initials(name)}
  </div>
);

/* ------------------------------ states ------------------------------ */

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cx("animate-spin text-brand-600", className)} />;

export const Skeleton = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-xl bg-slate-200/80", className)} />;

export function LoadingList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">{icon}</div>}
      <p className="text-[15px] font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-64 text-[13px] text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState icon={<AlertTriangle size={26} />} title="Something went wrong" hint={message} action={onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>} />
  );
}

export function Notice({ tone = "blue", icon, children }: { tone?: "blue" | "amber" | "red" | "green"; icon?: ReactNode; children: ReactNode }) {
  const styles = { blue: "bg-brand-100/70 text-brand-800", amber: "bg-[#fcebc8]/70 text-[#7a4f0a]", red: "bg-red-50 text-red-700", green: "bg-brand-100/70 text-brand-800" };
  return (
    <div className={cx("flex gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-snug", styles[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <Info size={16} />}</span>
      <div>{children}</div>
    </div>
  );
}

/* ------------------------------ switch ------------------------------ */

/** Green toggle (design system "selection controls"). Renders a real button with role="switch" for accessibility. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50", checked ? "bg-brand-600" : "bg-slate-300")}
    >
      <span className={cx("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/* ---------------------------- bottom sheet --------------------------- */

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="animate-fade-in absolute inset-0 bg-[#1f2a12]/45" onClick={onClose} />
      <div className="animate-sheet-up pb-safe relative max-h-[92%] w-full overflow-y-auto rounded-t-[28px] bg-[#fffcf5] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-[28px] bg-[#fffcf5] px-5 pb-2 pt-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-brand-100/70 text-brand-800">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 px-5 pb-4 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------- toasts ------------------------------ */

interface ToastItem { id: number; kind: "success" | "error" | "info"; text: string }
const ToastCtx = createContext<{ success: (t: string) => void; error: (t: string) => void; info: (t: string) => void }>({ success() {}, error() {}, info() {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((kind: ToastItem["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, kind, text }]);
    setTimeout(() => setItems((s) => s.filter((i) => i.id !== id)), kind === "error" ? 5500 : 3000);
  }, []);
  const api = useMemo(() => ({ success: (t: string) => push("success", t), error: (t: string) => push("error", t), info: (t: string) => push("info", t) }), [push]);
  return (
    <ToastCtx.Provider value={api}>
      {children}
      {createPortal(
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4" style={{ top: "calc(var(--safe-top) + 64px)" }}>
          {items.map((t) => (
            <div key={t.id} className="animate-fade-in pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl bg-[#1f2a12] px-4 py-3 text-[14px] text-white shadow-xl">
              {t.kind === "success" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-brand-300" /> : t.kind === "error" ? <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-400" /> : <Info size={18} className="mt-0.5 shrink-0 text-brand-200" />}
              <span>{t.text}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}
