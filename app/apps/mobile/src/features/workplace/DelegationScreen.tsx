import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarOff, Check, Lock, UserCog, UserRoundX } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, todayIst } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, ListCard, Notice, Screen, SectionTitle, Sheet, useToast } from "@/ui/kit";
import { Async, addDaysIso, dateOnly, DateInput, errMsg, getPath, isStatus, SearchBar, SelectInput, useDebounced, useGet } from "./shared";

interface Delegation {
  id: string;
  scope: string;
  startDate: string;
  endDate: string;
  status: string; // Active | Revoked
  delegate?: { id: string; email: string };
  delegator?: { id: string; email: string };
}
interface Mine { given: Delegation[]; received: Delegation[] }

/** A person who can receive delegated approvals. Work fields only. */
interface Delegate { userId: string; name: string; code: string; department: string | null; email: string }
interface RawAccess {
  employeeCode: string;
  legalName: string;
  departmentName: string | null;
  user: { id: string; email: string; status: string } | null;
}

const SCOPES = [
  { value: "LeaveApproval", label: "Leave approvals" },
  { value: "ExpenseApproval", label: "Expense approvals" },
  { value: "TravelApproval", label: "Travel approvals" },
  { value: "TimesheetApproval", label: "Timesheet approvals" },
  { value: "OvertimeApproval", label: "Overtime approvals" },
  { value: "All", label: "All approvals" },
] as const;
const scopeLabel = (s: string) => SCOPES.find((x) => x.value === s)?.label ?? s;

/**
 * The delegation API wants the delegate's *user* id, which the employee list doesn't carry, so the picker is built from
 * GET /people/user-access (employee ↔ login mapping). Only the work fields below are kept — personal email and roles are dropped here.
 */
async function loadDelegates(): Promise<Delegate[]> {
  const raw = await apiGet<RawAccess[]>("/people/user-access");
  return raw
    .filter((r) => r.user && r.user.status === "Active")
    .map((r) => ({ userId: r.user!.id, name: r.legalName, code: r.employeeCode, department: r.departmentName, email: r.user!.email }));
}

function phase(d: Delegation, today: string): { label: string; tone: "green" | "gray" | "amber" | "blue" } {
  if (d.status !== "Active") return { label: "Revoked", tone: "gray" };
  if (dateOnly(d.endDate) < today) return { label: "Ended", tone: "gray" };
  if (dateOnly(d.startDate) > today) return { label: "Scheduled", tone: "blue" };
  return { label: "Active", tone: "green" };
}

/* ------------------------------ create sheet ------------------------------ */

function CreateSheet({ open, onClose, delegates, myUserId }: { open: boolean; onClose: () => void; delegates: Delegate[]; myUserId: string | undefined }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState("");
  const query = useDebounced(text, 200).trim().toLowerCase();
  const [pick, setPick] = useState<Delegate | null>(null);
  const [scope, setScope] = useState<string>("LeaveApproval");
  const [from, setFrom] = useState(todayIst());
  const [to, setTo] = useState(addDaysIso(todayIst(), 6));
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (b: { delegateUserId: string; scope: string; startDate: string; endDate: string }) => apiPost("/access/delegations", b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "delegations"] });
      toast.success(`Approvals delegated to ${pick?.name}`);
      onClose();
    },
  });
  useEffect(() => {
    if (!open) return;
    setText("");
    setPick(null);
    setScope("LeaveApproval");
    setFrom(todayIst());
    setTo(addDaysIso(todayIst(), 6));
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const matches = useMemo(() => {
    const terms = query.split(/\s+/).filter(Boolean);
    return delegates
      .filter((d) => d.userId !== myUserId)
      .filter((d) => !terms.length || terms.every((t) => `${d.name} ${d.code} ${d.department ?? ""}`.toLowerCase().includes(t)))
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
      .slice(0, 50);
  }, [delegates, query, myUserId]);

  const rangeBad = !from || !to || to < from || from < todayIst();
  const submit = () => {
    setTouched(true);
    if (!pick || rangeBad) return;
    create.mutate({ delegateUserId: pick.userId, scope, startDate: from, endDate: to });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Delegate my approvals">
      <div className="space-y-2">
        <span className="text-[13px] font-medium text-ink/80">Who should approve while you're away?</span>
        {pick ? (
          <div className="glass flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2">
            <Avatar name={pick.name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{pick.name}</p>
              <p className="truncate text-[13px] text-muted">{pick.department ?? pick.code}</p>
            </div>
            <Button size="sm" variant="secondary" className="min-h-11" onClick={() => setPick(null)}>Change</Button>
          </div>
        ) : (
          <>
            <SearchBar value={text} onChange={setText} placeholder="Search by name or department" label="Search colleagues" />
            <div className="glass max-h-60 divide-y divide-line/70 overflow-y-auto rounded-2xl" role="listbox" aria-label="Colleagues">
              {matches.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-muted">{query ? `No one matches "${text.trim()}".` : "No colleagues to choose from."}</p>
              ) : (
                matches.map((d) => (
                  <button key={d.userId} role="option" aria-selected={false} onClick={() => setPick(d)} className="flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left active:bg-brand-50/80">
                    <Avatar name={d.name} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{d.name}</span>
                      <span className="block truncate text-[12px] text-muted">{d.department ?? d.code}</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </>
        )}
        {touched && !pick && <p className="text-xs text-red-600">Choose a colleague.</p>}
      </div>

      <Field label="What can they approve?">
        <SelectInput value={scope} onChange={(e) => setScope(e.target.value)}>
          {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <DateInput value={from} min={todayIst()} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} />
        </Field>
        <Field label="To" error={touched && rangeBad ? "Must be on or after the start date" : undefined}>
          <DateInput value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Notice>They'll be able to approve on your behalf for these dates. You can revoke this any time.</Notice>
      {create.isError && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>Delegate</Button>
    </Sheet>
  );
}

/* ------------------------------ screen ------------------------------ */

export function DelegationScreen() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [revoking, setRevoking] = useState<Delegation | null>(null);
  const today = todayIst();

  const mine = useGet(["workplace", "delegations", "mine"], getPath<Mine>("/access/delegations/mine"));
  const people = useGet(["workplace", "delegations", "people"], loadDelegates, { staleTime: 5 * 60_000 });
  const names = useMemo(() => new Map((people.data ?? []).map((p) => [p.email.toLowerCase(), p.name])), [people.data]);
  const who = (u?: { email: string }) => (u ? (names.get(u.email.toLowerCase()) ?? u.email) : "Unknown");

  const revoke = useMutation({
    mutationFn: (id: string) => apiPost(`/access/delegations/${id}/revoke`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["workplace", "delegations"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success("Delegation revoked");
      setRevoking(null);
    },
  });

  const noPicker = people.isError && isStatus(people.error, 403);

  return (
    <Screen title="Delegate approvals" back>
      <Card>
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><UserCog size={22} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Going on leave?</p>
            <p className="text-[13px] text-muted">Let a colleague approve requests on your behalf so nothing waits for you.</p>
          </div>
        </div>
        <Button block className="mt-4" disabled={noPicker || people.isLoading || (people.isSuccess && people.data.length === 0)} onClick={() => setOpen(true)}>
          New delegation
        </Button>
        {noPicker && (
          <p className="mt-3 flex items-start gap-2 text-[12px] text-muted">
            <Lock size={14} className="mt-0.5 shrink-0" />
            Choosing a delegate isn't available for your role yet — ask HR to set it up. You can still see and revoke your existing delegations below.
          </p>
        )}
        {people.isError && !noPicker && (
          <p className="mt-3 text-[12px] text-red-700">Couldn't load colleagues: {errMsg(people.error)} <button className="font-semibold underline" onClick={() => void people.refetch()}>Retry</button></p>
        )}
      </Card>

      <Async<Mine>
        query={mine}
        rows={3}
        forbidden="Delegation isn't available for your role."
      >
        {(d) => (
          <>
            <SectionTitle>Delegated by me</SectionTitle>
            {d.given.length === 0 ? (
              <Card>
                <EmptyState icon={<UserRoundX size={26} />} title="No delegations" hint="When you hand over your approvals, they'll be listed here." />
              </Card>
            ) : (
              <ListCard>
                {d.given.map((g) => {
                  const ph = phase(g, today);
                  const live = g.status === "Active" && dateOnly(g.endDate) >= today;
                  return (
                    <div key={g.id} className="flex min-h-[72px] items-center gap-3 px-4 py-3">
                      <Avatar name={who(g.delegate)} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{who(g.delegate)}</p>
                        <p className="truncate text-[13px] text-muted">{scopeLabel(g.scope)}</p>
                        <p className="flex items-center gap-1 text-[12px] text-muted">{fmtDate(g.startDate, { day: "numeric", month: "short" })}<ArrowRight size={11} />{fmtDate(g.endDate, { day: "numeric", month: "short", year: "numeric" })}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <Badge tone={ph.tone}>{ph.label}</Badge>
                        {live && <button onClick={() => setRevoking(g)} className="min-h-11 px-1 text-[13px] font-semibold text-red-600 underline underline-offset-4" aria-label={`Revoke delegation to ${who(g.delegate)}`}>Revoke</button>}
                      </div>
                    </div>
                  );
                })}
              </ListCard>
            )}

            <SectionTitle>Delegated to me</SectionTitle>
            {d.received.length === 0 ? (
              <Card>
                <p className="flex items-center justify-center gap-2 text-center text-[13px] text-muted"><CalendarOff size={16} /> Nobody has delegated approvals to you.</p>
              </Card>
            ) : (
              <ListCard>
                {d.received.map((r) => {
                  const ph = phase(r, today);
                  return (
                    <div key={r.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                      <Avatar name={who(r.delegator)} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">From {who(r.delegator)}</p>
                        <p className="truncate text-[13px] text-muted">{scopeLabel(r.scope)} · {fmtDate(r.startDate, { day: "numeric", month: "short" })} – {fmtDate(r.endDate, { day: "numeric", month: "short" })}</p>
                      </div>
                      <Badge tone={ph.tone}>{ph.label}</Badge>
                    </div>
                  );
                })}
              </ListCard>
            )}
          </>
        )}
      </Async>

      <CreateSheet open={open} onClose={() => setOpen(false)} delegates={people.data ?? []} myUserId={me?.user.id} />

      <Sheet open={!!revoking} onClose={() => setRevoking(null)} title="Revoke this delegation?">
        {revoking && (
          <>
            <p className="flex items-start gap-2 text-[14px]"><Check size={16} className="mt-0.5 shrink-0 text-brand-600" /> {who(revoking.delegate)} will no longer be able to approve {scopeLabel(revoking.scope).toLowerCase()} for you.</p>
            {revoke.isError && <Notice tone="red">{errMsg(revoke.error)}</Notice>}
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => setRevoking(null)}>Keep it</Button>
              <Button variant="danger" loading={revoke.isPending} onClick={() => revoke.mutate(revoking.id)}>Revoke</Button>
            </div>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
