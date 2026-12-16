import type { ReactNode } from "react";

/** Staffsy leaf mark. A placeholder vector in the brand greens — swap the paths for the final logo asset when it exists. */
export function LeafMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="leafA" x1="10" y1="6" x2="40" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7BA044" />
          <stop offset="1" stopColor="#3F5A22" />
        </linearGradient>
      </defs>
      <path d="M36 4C15 9 5 30 13 52c4 5 10 8 16 8-3-15-1-30 10-42 5-5 11-8 17-9C50 4 43 2 36 4Z" fill="url(#leafA)" />
      <path d="M45 25c10 0 17 8 15 19-6 2-14 0-18-7-2-4-2-8 3-12Z" fill="#A9C76E" />
      <path d="M26 56C24 40 28 26 40 14" stroke="#F3F7E8" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
    </svg>
  );
}

export function Logo({ size = 44, subtitle = "Employee Portal" }: { size?: number; subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LeafMark size={size} />
      <div className="leading-none">
        <div className="text-[28px] font-extrabold tracking-tight text-brand-800">HRMS</div>
        <div className="mt-1 text-[13px] text-ink/70">{subtitle}</div>
      </div>
    </div>
  );
}

export interface DonutSegment {
  value: number;
  color: string;
}

/** Ring chart (leave balance). Segments are drawn in order over a faint track; children render in the centre. */
export function Donut({ segments, size = 132, stroke = 13, children }: { segments: DonutSegment[]; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((a, s) => a + Math.max(0, s.value), 0) || 1;
  let offset = 0;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e6e8dd" strokeWidth={stroke} opacity={0.7} />
        {segments.map((s, i) => {
          const len = (Math.max(0, s.value) / total) * c;
          const el = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${Math.max(0, len - 3)} ${c}`} strokeDashoffset={-offset} />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Label/value row used in detail cards (In Time, Gross Salary, Department…). */
export function InfoRow({ icon, label, value, strong }: { icon?: ReactNode; label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-[14px]">
      {icon && <span className="text-muted">{icon}</span>}
      <span className={strong ? "font-semibold" : "text-ink/75"}>{label}</span>
      <span className={`ml-auto ${strong ? "font-bold" : "font-medium"}`}>{value}</span>
    </div>
  );
}
