import { useMemo, useState } from "react";
import { BadgeCheck, Briefcase, Building2, ChevronDown, ChevronRight, Network, SearchX, UserRound, Users } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Badge, Button, EmptyState, ErrorState, LoadingList, Screen, Segmented, Sheet } from "@/ui/kit";
import { loadPeople, type Person } from "./people";
import { SearchBar, errMsg, useDebounced, useGet } from "./shared";

interface TreeNode { id: string; code: string | null; name: string; type: string; children: TreeNode[] }
interface DeptTree { companies: TreeNode[]; orgUnits: TreeNode[]; departments: TreeNode[] }

type View = "people" | "departments";
interface Row { node: TreeNode; depth: number; expanded: boolean; hasKids: boolean }

const EMPTY: TreeNode[] = [];
const MAX_ROWS = 250;
const INDENT = 16;
const MAX_INDENT_LEVELS = 5;

/** Index the tree once: parent pointers and descendant counts power the detail sheet and "You" auto-expansion. */
function indexTree(roots: TreeNode[]) {
  const parent = new Map<string, TreeNode | null>();
  const byId = new Map<string, TreeNode>();
  const size = new Map<string, number>(); // total descendants
  let count = 0;
  const walk = (n: TreeNode, p: TreeNode | null): number => {
    parent.set(n.id, p);
    byId.set(n.id, n);
    count++;
    let d = 0;
    for (const c of n.children) d += 1 + walk(c, n);
    size.set(n.id, d);
    return d;
  };
  roots.forEach((r) => walk(r, null));
  return { parent, byId, size, count };
}

/** Nodes to show for a search: every match plus its ancestors, so a hit is always shown in context. */
function searchVisible(roots: TreeNode[], q: string): Set<string> {
  const terms = q.split(/\s+/).filter(Boolean);
  const keep = new Set<string>();
  const walk = (n: TreeNode): boolean => {
    const hay = `${n.name} ${n.code ?? ""}`.toLowerCase();
    let any = terms.every((t) => hay.includes(t));
    for (const c of n.children) if (walk(c)) any = true;
    if (any) keep.add(n.id);
    return any;
  };
  roots.forEach(walk);
  return keep;
}

function flatten(roots: TreeNode[], isExpanded: (n: TreeNode, depth: number) => boolean, only: Set<string> | null): Row[] {
  const out: Row[] = [];
  const walk = (n: TreeNode, depth: number) => {
    if (only && !only.has(n.id)) return;
    const kids = only ? n.children.filter((c) => only.has(c.id)) : n.children;
    const expanded = kids.length > 0 && isExpanded(n, depth);
    out.push({ node: n, depth, expanded, hasKids: kids.length > 0 });
    if (expanded) for (const c of kids) walk(c, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}

const TYPE_LABEL: Record<string, string> = { Company: "Company", OrgUnit: "Org unit", Department: "Department", Employee: "Employee" };

export function OrgChartScreen() {
  const { me } = useAuth();
  const [view, setView] = useState<View>("people");
  const [text, setText] = useState("");
  const q = useDebounced(text, 200).trim().toLowerCase();
  const [override, setOverride] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState(MAX_ROWS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const people = useGet(["workplace", "org", "people"], () => apiGet<TreeNode[]>("/org/tree/people"), { staleTime: 60_000 });
  const depts = useGet(["workplace", "org", "departments"], async () => {
    const d = await apiGet<DeptTree>("/org/tree");
    return [...(d.companies ?? []), ...(d.orgUnits ?? []), ...(d.departments ?? [])];
  }, { staleTime: 60_000, enabled: view === "departments" });
  // Work-field details (department, designation); the chart still works without them.
  const details = useGet(["workplace", "org", "details"], loadPeople, { staleTime: 5 * 60_000 });
  const detailById = useMemo(() => new Map((details.data ?? []).map((p) => [p.id, p])), [details.data]);

  const active = view === "people" ? people : depts;
  const roots = active.data ?? EMPTY;
  const index = useMemo(() => indexTree(roots), [roots]);

  // Ancestors of "You" start expanded so you land on yourself, whatever the depth.
  const myPath = useMemo(() => {
    const s = new Set<string>();
    if (view !== "people" || !me) return s;
    let p = index.parent.get(me.employee.id) ?? null;
    while (p) {
      s.add(p.id);
      p = index.parent.get(p.id) ?? null;
    }
    return s;
  }, [index, me, view]);

  const searching = q.length > 0;
  const only = useMemo(() => (searching ? searchVisible(roots, q) : null), [roots, q, searching]);
  const rows = useMemo(
    () => flatten(roots, (n, depth) => (searching ? (override[n.id] ?? true) : (override[n.id] ?? (depth === 0 || myPath.has(n.id)))), only),
    [roots, override, myPath, only, searching],
  );

  const toggle = (r: Row) => setOverride((o) => ({ ...o, [r.node.id]: !r.expanded }));
  const setAll = (value: boolean) => {
    const o: Record<string, boolean> = {};
    index.byId.forEach((n) => {
      if (n.children.length) o[n.id] = value;
    });
    setOverride(o);
  };

  const selected = selectedId ? (index.byId.get(selectedId) ?? null) : null;
  const subtitle = active.data ? `${index.count} ${view === "people" ? "people" : "units"}` : undefined;

  return (
    <Screen title="Org chart" subtitle={subtitle} back bare>
      <div className="sticky top-0 z-10 space-y-2.5 bg-[rgba(255,249,239,0.7)] px-4 py-2.5 backdrop-blur-md">
        <Segmented<View>
          value={view}
          onChange={(v) => {
            setView(v);
            setOverride({});
            setShown(MAX_ROWS);
            setText("");
          }}
          options={[
            { value: "people", label: "People" },
            { value: "departments", label: "Departments" },
          ]}
        />
        <SearchBar value={text} onChange={(v) => { setText(v); setShown(MAX_ROWS); }} placeholder={view === "people" ? "Search by name or code…" : "Search departments…"} label="Search the org chart" />
      </div>

      <div className="px-4 pb-6 pt-2">
        {active.isLoading ? (
          <LoadingList rows={7} />
        ) : active.isError ? (
          <ErrorState message={errMsg(active.error)} onRetry={() => void active.refetch()} />
        ) : roots.length === 0 ? (
          <EmptyState icon={<Network size={26} />} title={view === "people" ? "No reporting lines yet" : "No departments yet"} hint="The chart fills in as people and reporting lines are added." />
        ) : rows.length === 0 ? (
          <EmptyState icon={<SearchX size={26} />} title="No one found" hint={`Nothing matches "${text.trim()}".`} />
        ) : (
          <>
            {!searching && index.count > roots.length && (
              <div className="mb-2 flex justify-end gap-1">
                <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setAll(true)}>Expand all</Button>
                <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setAll(false)}>Collapse all</Button>
              </div>
            )}
            <ul className="glass divide-y divide-line/60 overflow-hidden rounded-[22px]" role="tree" aria-label="Reporting structure">
              {rows.slice(0, shown).map((r) => {
                const isMe = view === "people" && me?.employee.id === r.node.id;
                const reports = r.node.children.length;
                const sub =
                  view === "people"
                    ? [detailById.get(r.node.id)?.designation, reports ? `${reports} ${reports === 1 ? "report" : "reports"}` : null].filter(Boolean).join(" · ") || r.node.code || ""
                    : [r.node.code, TYPE_LABEL[r.node.type] ?? r.node.type].filter(Boolean).join(" · ");
                return (
                  <li key={r.node.id} role="treeitem" aria-expanded={r.hasKids ? r.expanded : undefined} aria-level={r.depth + 1} className={`flex items-center ${isMe ? "bg-brand-50/80" : ""}`} style={{ paddingLeft: Math.min(r.depth, MAX_INDENT_LEVELS) * INDENT }}>
                    {r.hasKids ? (
                      <button aria-label={`${r.expanded ? "Collapse" : "Expand"} ${r.node.name}`} onClick={() => toggle(r)} className="grid h-11 w-11 shrink-0 place-items-center text-muted active:text-brand-700">
                        {r.expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                      </button>
                    ) : (
                      <span className="w-11 shrink-0" />
                    )}
                    <button onClick={() => setSelectedId(r.node.id)} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left active:bg-brand-50/80">
                      {view === "people" ? (
                        <Avatar name={r.node.name} size={38} />
                      ) : (
                        <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><Building2 size={18} /></span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium">{r.node.name}</span>
                          {isMe && <Badge tone="blue">You</Badge>}
                        </span>
                        {sub && <span className="block truncate text-[12px] text-muted">{sub}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {rows.length > shown && (
              <Button block variant="ghost" className="mt-2" onClick={() => setShown((n) => n + MAX_ROWS)}>
                Show more ({rows.length - shown} more)
              </Button>
            )}
          </>
        )}
      </div>

      <DetailSheet
        node={selected}
        view={view}
        person={selected ? detailById.get(selected.id) : undefined}
        parent={selected ? (index.parent.get(selected.id) ?? null) : null}
        total={selected ? (index.size.get(selected.id) ?? 0) : 0}
        meId={me?.employee.id}
        onSelect={(id) => setSelectedId(id)}
        onClose={() => setSelectedId(null)}
      />
    </Screen>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null | undefined }) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted">{label}</p>
        <p className="truncate text-[15px] font-medium">{value || "—"}</p>
      </div>
    </div>
  );
}

function DetailSheet({ node, view, person, parent, total, meId, onSelect, onClose }: { node: TreeNode | null; view: View; person: Person | undefined; parent: TreeNode | null; total: number; meId: string | undefined; onSelect: (id: string) => void; onClose: () => void }) {
  const isPeople = view === "people";
  return (
    <Sheet open={!!node} onClose={onClose} title={isPeople ? "Colleague" : "Unit"}>
      {node && (
        <>
          <div className="flex flex-col items-center gap-2 pb-1 text-center">
            {isPeople ? <Avatar name={node.name} size={80} /> : <span className="grid h-20 w-20 place-items-center rounded-full bg-brand-100 text-brand-700"><Building2 size={34} /></span>}
            <div>
              <p className="text-[20px] font-bold leading-tight">{node.name}</p>
              {isPeople && person?.designation && <p className="text-[14px] text-muted">{person.designation}</p>}
              {isPeople && meId === node.id && <div className="mt-1.5"><Badge tone="blue">You</Badge></div>}
            </div>
          </div>
          <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
            <Detail icon={<BadgeCheck size={18} />} label={isPeople ? "Employee code" : "Code"} value={node.code} />
            {isPeople ? (
              <>
                <Detail icon={<Building2 size={18} />} label="Department" value={person?.department} />
                <Detail icon={<Briefcase size={18} />} label="Designation" value={person?.designation} />
                <Detail icon={<UserRound size={18} />} label="Reports to" value={parent?.name ?? "Top of the chart"} />
              </>
            ) : (
              <>
                <Detail icon={<Building2 size={18} />} label="Type" value={TYPE_LABEL[node.type] ?? node.type} />
                <Detail icon={<Network size={18} />} label="Part of" value={parent?.name ?? "Top level"} />
              </>
            )}
            <Detail icon={<Users size={18} />} label={isPeople ? "Direct reports" : "Sub-units"} value={node.children.length ? `${node.children.length}${total > node.children.length ? ` · ${total} in total` : ""}` : "None"} />
          </div>
          {node.children.length > 0 && (
            <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
              {node.children.slice(0, 8).map((c) => (
                <button key={c.id} onClick={() => onSelect(c.id)} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left active:bg-brand-50/80">
                  {isPeople ? <Avatar name={c.name} size={34} /> : <Building2 size={18} className="text-brand-700" />}
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{c.name}</span>
                  <ChevronRight size={18} className="text-muted/50" />
                </button>
              ))}
              {node.children.length > 8 && <p className="px-4 py-3 text-[12px] text-muted">+{node.children.length - 8} more</p>}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
