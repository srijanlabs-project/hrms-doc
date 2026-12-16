import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Briefcase, BadgeCheck, ChevronRight, Search, UserRound, UserRoundX, X } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Badge, EmptyState, ErrorState, LoadingList, Screen, Sheet } from "@/ui/kit";

/** Work-appropriate subset only. */
interface Person {
  id: string;
  code: string;
  name: string;
  department: string | null;
  designation: string | null;
  managerName: string | null;
}

/**
 * GET /people/employees returns the full HR record (personal email, mobile, DOB…) to every
 * authenticated user. The directory deliberately copies ONLY the fields above out of the
 * response inside queryFn, so personal data never reaches component state or the query cache.
 */
interface RawEmployee {
  id: string;
  employeeCode: string;
  legalName: string;
  preferredName: string | null;
  status: string;
  managerId: string | null;
  designationId: string | null;
  department: { name: string } | null;
}
interface RawDesignation { id: string; title: string }

const HIDDEN_STATUSES = new Set(["Draft", "Separated", "Archived"]);

async function loadDirectory(): Promise<Person[]> {
  const [raw, designations] = await Promise.all([
    apiGet<RawEmployee[]>("/people/employees"),
    // Nice-to-have: titles for designations; the directory still works if this is unavailable.
    apiGet<RawDesignation[]>("/org/designations").catch(() => [] as RawDesignation[]),
  ]);
  const titles = new Map(designations.map((d) => [d.id, d.title]));
  const names = new Map(raw.map((e) => [e.id, e.preferredName || e.legalName]));
  return raw
    .filter((e) => !HIDDEN_STATUSES.has(e.status))
    .map((e) => ({
      id: e.id,
      code: e.employeeCode,
      name: e.preferredName || e.legalName,
      department: e.department?.name ?? null,
      designation: e.designationId ? (titles.get(e.designationId) ?? null) : null,
      managerName: e.managerId ? (names.get(e.managerId) ?? null) : null,
    }));
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function DirectoryScreen() {
  const { me } = useAuth();
  const [text, setText] = useState("");
  const query = useDebounced(text, 250).trim().toLowerCase();
  const [selected, setSelected] = useState<Person | null>(null);

  const q = useQuery({ queryKey: ["directory"], queryFn: loadDirectory, refetchOnMount: "always" });

  const groups = useMemo(() => {
    const terms = query.split(/\s+/).filter(Boolean);
    const matches = (q.data ?? []).filter((p) => {
      if (!terms.length) return true;
      const hay = `${p.name} ${p.code} ${p.department ?? ""} ${p.designation ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    matches.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
    const map = new Map<string, Person[]>();
    for (const p of matches) {
      const letter = /[a-z]/i.test(p.name[0] ?? "") ? p.name[0]!.toUpperCase() : "#";
      map.set(letter, [...(map.get(letter) ?? []), p]);
    }
    return { total: matches.length, letters: [...map.entries()] };
  }, [q.data, query]);

  return (
    <Screen title="Directory" subtitle={q.data ? `${q.data.length} people` : undefined} back bare>
      <div className="sticky top-0 z-10 bg-[rgba(255,249,239,0.7)] px-4 py-2.5 backdrop-blur-md">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search by name, department…"
            aria-label="Search the directory"
            enterKeyHint="search"
            className="glass h-12 w-full rounded-2xl pl-10 pr-11 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden"
          />
          {text && (
            <button aria-label="Clear search" onClick={() => setText("")} className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-muted active:bg-brand-100/70">
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="px-4 pb-6 pt-3">
        {q.isLoading ? (
          <LoadingList rows={7} />
        ) : q.isError ? (
          <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />
        ) : groups.total === 0 ? (
          query ? (
            <EmptyState icon={<UserRoundX size={26} />} title="No one found" hint={`Nothing matches "${text.trim()}". Try a name, employee code or department.`} />
          ) : (
            <EmptyState icon={<UserRound size={26} />} title="The directory is empty" hint="People will appear here once they're added." />
          )
        ) : (
          <div className="space-y-4">
            {groups.letters.map(([letter, people]) => (
              <section key={letter}>
                <h2 className="px-1 pb-1.5 text-[13px] font-semibold text-brand-700">{letter}</h2>
                <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
                  {people.map((p) => (
                    <button key={p.id} onClick={() => setSelected(p)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-brand-50/80">
                      <Avatar name={p.name} size={42} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium">{p.name}</span>
                          {me?.employee.id === p.id && <Badge tone="blue">You</Badge>}
                        </span>
                        <span className="block truncate text-[13px] text-muted">{p.department ?? p.designation ?? p.code}</span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-muted/50" />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <Sheet open={!!selected} onClose={() => setSelected(null)} title="Colleague">
        {selected && (
          <>
            <div className="flex flex-col items-center gap-2 pb-1 text-center">
              <Avatar name={selected.name} size={80} />
              <div>
                <p className="text-[20px] font-bold leading-tight">{selected.name}</p>
                {selected.designation && <p className="text-[14px] text-muted">{selected.designation}</p>}
              </div>
            </div>
            <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
              <Detail icon={<BadgeCheck size={18} />} label="Employee code" value={selected.code} />
              <Detail icon={<Building2 size={18} />} label="Department" value={selected.department} />
              <Detail icon={<Briefcase size={18} />} label="Designation" value={selected.designation} />
              <Detail icon={<UserRound size={18} />} label="Reports to" value={selected.managerName} />
            </div>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted">{label}</p>
        <p className="truncate text-[15px] font-medium">{value ?? "—"}</p>
      </div>
    </div>
  );
}
