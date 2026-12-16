import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, EyeOff, Pencil } from "lucide-react";
import { apiGet, apiPut } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtMoney } from "@/lib/format";
import { Badge, Button, Card, Field, Input, LoadingList, Notice, Screen, SectionTitle, Segmented, Sheet, useToast } from "@/ui/kit";
import { currentFy, errText, LoadError, numStr, Progress, Status } from "./shared";

/** Caps the payroll engine applies when it works out Chapter VI-A deductions (apps/api payroll/calc/chapter-vi-a.ts). */
const CAP_80C = 150_000;
const CAP_80D = 100_000;

type Regime = "Old" | "New";

interface TaxProfile { id: string; panNumber: string | null; taxRegime: Regime | null; regimeElectedForFy: string | null }
/** GET /people/employees/:id/identity-finance also returns masked ID documents and bank accounts; only the tax profile is used here. */
interface Finance { taxProfile: TaxProfile | null }
interface Declaration {
  id: string;
  financialYear: string;
  section80C: number;
  section80D: number;
  section80G: number;
  rentPaidMonthly: number | null;
  isMetroCity: boolean;
  status: "Declared" | "ProofSubmitted" | "Verified" | string;
  updatedAt: string;
}

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const maskPan = (pan: string) => `${"•".repeat(Math.max(0, pan.length - 4))}${pan.slice(-4)}`;
const rupees = (v: string) => (v === "" ? 0 : Number(v));

export function TaxScreen() {
  const { me, meLoading } = useAuth();
  const employeeId = me?.employee.id;
  const fy = currentFy();

  const finance = useQuery({ queryKey: ["tax", "finance", employeeId], queryFn: () => apiGet<Finance>(`/people/employees/${employeeId}/identity-finance`), enabled: !!employeeId, refetchOnMount: "always" });
  const decls = useQuery({ queryKey: ["tax", "decl", employeeId], queryFn: () => apiGet<Declaration[]>(`/people/employees/${employeeId}/investment-declarations`), enabled: !!employeeId, refetchOnMount: "always" });

  const loading = meLoading || !employeeId || finance.isLoading || decls.isLoading;
  const error = finance.error ?? decls.error;
  const profile = finance.data?.taxProfile ?? null;
  const decl = decls.data?.find((d) => d.financialYear === fy) ?? null;

  return (
    <Screen title="Tax & declarations" back subtitle={`Financial year ${fy}`}>
      {loading && !error ? (
        <LoadingList rows={3} />
      ) : error ? (
        <LoadError error={error} onRetry={() => { void finance.refetch(); void decls.refetch(); }} />
      ) : (
        <>
          <RegimeCard employeeId={employeeId!} fy={fy} profile={profile} declared={decl ? counted(decl.section80C, decl.section80D, decl.section80G) : 0} />
          <PanCard employeeId={employeeId!} pan={profile?.panNumber ?? null} />
          <SectionTitle>Investment declarations</SectionTitle>
          <DeclarationForm key={decl?.updatedAt ?? "none"} employeeId={employeeId!} fy={fy} decl={decl} regime={profile?.taxRegime && profile.regimeElectedForFy === fy ? profile.taxRegime : null} />
        </>
      )}
    </Screen>
  );
}

const counted = (c: number, d: number, g: number) => Math.min(c, CAP_80C) + Math.min(d, CAP_80D) + g;

/* ------------------------------ regime ------------------------------ */

const REGIMES: { value: Regime; title: string; tag: string; points: string[] }[] = [
  {
    value: "New",
    title: "New regime",
    tag: "Simple, lower rates",
    points: ["Lower tax rates across the slabs", "Almost no deductions — 80C, 80D and HRA don't reduce your tax", "Nothing to declare or prove"],
  },
  {
    value: "Old",
    title: "Old regime",
    tag: "Higher rates, more deductions",
    points: ["Higher tax rates across the slabs", "You can reduce taxable income with 80C, 80D, HRA, home-loan interest and more", "Needs declarations, and proofs at year end"],
  },
];

function RegimeCard({ employeeId, fy, profile, declared }: { employeeId: string; fy: string; profile: TaxProfile | null; declared: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const elected = profile?.taxRegime && profile.regimeElectedForFy === fy ? profile.taxRegime : null;
  const [choice, setChoice] = useState<Regime>(elected ?? profile?.taxRegime ?? "New");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => apiPut(`/people/employees/${employeeId}/tax-profile`, { taxRegime: choice, regimeElectedForFy: fy }),
    onSuccess: () => {
      toast.success(`${choice} regime saved for ${fy}`);
      setError(null);
      void qc.invalidateQueries({ queryKey: ["tax"] });
    },
    onError: (e) => setError(errText(e, "Couldn't save your choice. Try again.")),
  });

  const unchanged = elected === choice;
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[16px] font-semibold">Tax regime for {fy}</h2>
        {elected ? <Badge tone="green">Elected: {elected}</Badge> : <Badge tone="amber">Not chosen</Badge>}
      </div>
      {!elected && (
        <p className="text-[13px] text-muted">
          {profile?.taxRegime && profile.regimeElectedForFy ? `Your last choice (${profile.taxRegime}) was for ${profile.regimeElectedForFy}. ` : ""}
          Until you choose, the New regime is assumed.
        </p>
      )}
      <div role="radiogroup" aria-label="Tax regime" className="space-y-2.5">
        {REGIMES.map((r) => {
          const on = choice === r.value;
          return (
            <button key={r.value} role="radio" aria-checked={on} onClick={() => setChoice(r.value)} className={`w-full rounded-2xl border p-3.5 text-left transition ${on ? "border-brand-600 bg-brand-50/90 ring-4 ring-brand-100" : "border-line bg-white/70 active:bg-white"}`}>
              <div className="flex items-center gap-2.5">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300"}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                <span className="text-[15px] font-semibold">{r.title}</span>
                <span className="ml-auto text-[12px] text-muted">{r.tag}</span>
              </div>
              <ul className="mt-2 space-y-1 pl-[30px] text-[13px] text-ink/80">
                {r.points.map((p) => <li key={p} className="list-disc">{p}</li>)}
              </ul>
            </button>
          );
        })}
      </div>
      <p className="text-[12px] text-muted">
        Which one saves more depends on your salary and how much you invest or pay in rent.
        {declared > 0 ? ` You've declared ${fmtMoney(declared)} of deductions this year — the Old regime only helps if that's large.` : " If you don't plan to claim many deductions, the New regime is usually the simpler choice."} Ask your payroll team if you're unsure.
      </p>
      {error && <Notice tone="red">{error}</Notice>}
      <Button block disabled={unchanged} loading={save.isPending} onClick={() => save.mutate()}>{elected ? "Update my choice" : "Confirm my choice"}</Button>
    </Card>
  );
}

/* ------------------------------ PAN ------------------------------ */

function PanCard({ employeeId, pan }: { employeeId: string; pan: string | null }) {
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(false);
  // Re-mask whenever the sheet closes or the screen is left, so a PAN is never left on screen.
  useEffect(() => { if (!editing) setShow(false); }, [editing]);
  return (
    <Card>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">PAN</p>
          <p className="truncate text-[17px] font-semibold tracking-wider tabular-nums">{pan ? (show ? pan : maskPan(pan)) : "Not added"}</p>
        </div>
        {pan && (
          <button aria-label={show ? "Hide PAN" : "Show PAN"} onClick={() => setShow((s) => !s)} className="grid h-11 w-11 place-items-center rounded-full text-brand-800 active:bg-brand-100/70">
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
        <button aria-label={pan ? "Edit PAN" : "Add PAN"} onClick={() => setEditing(true)} className="grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-brand-800 active:bg-brand-200">
          <Pencil size={18} />
        </button>
      </div>
      {!pan && <p className="mt-2 text-[12px] text-muted">Without a PAN, tax may be deducted at a higher rate. Add it so payroll can use it.</p>}
      <Sheet open={editing} onClose={() => setEditing(false)} title={pan ? "Update PAN" : "Add PAN"}>
        <PanForm employeeId={employeeId} onDone={() => setEditing(false)} />
      </Sheet>
    </Card>
  );
}

function PanForm({ employeeId, onDone }: { employeeId: string; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => apiPut(`/people/employees/${employeeId}/tax-profile`, { panNumber: value }),
    onSuccess: () => {
      toast.success("PAN saved");
      void qc.invalidateQueries({ queryKey: ["tax"] });
      onDone();
    },
    onError: (e) => setError(errText(e, "Couldn't save your PAN. Try again.")),
  });
  const submit = () => {
    if (!PAN_RE.test(value)) return setError("A PAN has 5 letters, 4 digits, then 1 letter — e.g. ABCDE1234F.");
    setError(null);
    save.mutate();
  };
  return (
    <>
      <Field label="PAN" error={error ?? undefined} hint="As printed on your PAN card.">
        <Input value={value} maxLength={10} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => { setValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); setError(null); }} placeholder="ABCDE1234F" className="tracking-widest" />
      </Field>
      <Button block loading={save.isPending} disabled={value.length === 0} onClick={submit}>Save PAN</Button>
    </>
  );
}

/* ------------------------------ declarations ------------------------------ */

function CapMeter({ value, cap, label }: { value: number; cap: number; label: string }) {
  const over = value > cap;
  return (
    <div className="space-y-1.5">
      <Progress value={value} max={cap} tone={over ? "amber" : "green"} label={label} />
      <p className={`text-[12px] ${over ? "text-[#8a5a0b]" : "text-muted"}`}>
        {over ? `${fmtMoney(value)} entered — only ${fmtMoney(cap)} counts. ${fmtMoney(value - cap)} won't reduce your tax.` : `${fmtMoney(value)} of ${fmtMoney(cap)} · ${fmtMoney(cap - value)} room left`}
      </p>
    </div>
  );
}

function DeclarationForm({ employeeId, fy, decl, regime }: { employeeId: string; fy: string; decl: Declaration | null; regime: Regime | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const init = (n: number | null | undefined) => (n ? String(n) : "");
  const [c80, setC80] = useState(init(decl?.section80C));
  const [d80, setD80] = useState(init(decl?.section80D));
  const [g80, setG80] = useState(init(decl?.section80G));
  const [rent, setRent] = useState(init(decl?.rentPaidMonthly));
  const [metro, setMetro] = useState(decl?.isMetroCity ?? false);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(() => counted(rupees(c80), rupees(d80), rupees(g80)), [c80, d80, g80]);
  const dirty = c80 !== init(decl?.section80C) || d80 !== init(decl?.section80D) || g80 !== init(decl?.section80G) || rent !== init(decl?.rentPaidMonthly) || metro !== (decl?.isMetroCity ?? false);

  const save = useMutation({
    mutationFn: () =>
      apiPut<Declaration>(`/people/employees/${employeeId}/investment-declarations`, {
        financialYear: fy,
        section80C: rupees(c80),
        section80D: rupees(d80),
        section80G: rupees(g80),
        // The API can't clear rent back to "none", so only send it when there is something to say.
        ...(rent !== "" ? { rentPaidMonthly: Number(rent) } : decl?.rentPaidMonthly != null ? { rentPaidMonthly: 0 } : {}),
        isMetroCity: metro,
      }),
    onSuccess: () => {
      toast.success("Declaration saved");
      setError(null);
      void qc.invalidateQueries({ queryKey: ["tax"] });
    },
    onError: (e) => setError(errText(e, "Couldn't save your declaration. Try again.")),
  });

  const submit = () => {
    const bad = [c80, d80, g80, rent].some((v) => v !== "" && !(Number(v) >= 0 && Number.isFinite(Number(v))));
    if (bad) return setError("Enter amounts as plain numbers, for example 50000.");
    setError(null);
    save.mutate();
  };

  const money = (v: string, set: (s: string) => void) => (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">₹</span>
      <Input inputMode="decimal" value={v} onChange={(e) => set(numStr(e.target.value))} placeholder="0" className="pl-8" />
    </div>
  );

  return (
    <div className="space-y-3">
      <Card className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] text-muted">Deductions counted</p>
          <p className="text-[24px] font-bold tabular-nums text-brand-800">{fmtMoney(total)}</p>
        </div>
        {decl ? <Status status={decl.status} /> : <Badge tone="gray">Not declared</Badge>}
      </Card>

      {regime !== "Old" && (
        <Notice tone="amber">
          {regime === "New" ? "You've chosen the New regime, which generally doesn't allow these deductions. They only lower your tax if you switch to the Old regime above." : "You haven't chosen a regime yet, so the New one is assumed — which generally doesn't allow these deductions. Pick the Old regime above if you want them to count."}
        </Notice>
      )}

      <Card className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">Section 80C</h3>
          <p className="text-[12px] text-muted">PPF, ELSS funds, life-insurance premiums, children's tuition fees, home-loan principal, 5-year tax-saver FDs.</p>
        </div>
        <Field label="Amount for the year">{money(c80, setC80)}</Field>
        <CapMeter value={rupees(c80)} cap={CAP_80C} label="80C limit" />
      </Card>

      <Card className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">Section 80D</h3>
          <p className="text-[12px] text-muted">Health-insurance premiums for you, your family and your parents.</p>
        </div>
        <Field label="Amount for the year">{money(d80, setD80)}</Field>
        <CapMeter value={rupees(d80)} cap={CAP_80D} label="80D limit" />
      </Card>

      <Card className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">Section 80G</h3>
          <p className="text-[12px] text-muted">Donations to approved charities. Counted as you declare them; keep the receipts.</p>
        </div>
        <Field label="Amount for the year">{money(g80, setG80)}</Field>
      </Card>

      <Card className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">House rent (HRA)</h3>
          <p className="text-[12px] text-muted">If you pay rent, part of your HRA can be tax-free. The limit is higher in metro cities.</p>
        </div>
        <Field label="Rent you pay each month" hint={rent && Number(rent) > 0 ? `${fmtMoney(Number(rent) * 12)} a year` : undefined}>{money(rent, setRent)}</Field>
        <div className="space-y-1.5">
          <span className="text-[13px] font-medium text-ink/80">Where do you live?</span>
          <Segmented<"no" | "yes"> value={metro ? "yes" : "no"} onChange={(v) => setMetro(v === "yes")} options={[{ value: "no", label: "Other city" }, { value: "yes", label: "Metro" }]} />
          <p className="text-[12px] text-muted">Metro means Delhi, Mumbai, Kolkata or Chennai.</p>
        </div>
      </Card>

      {error && <Notice tone="red">{error}</Notice>}
      <Button block disabled={!dirty} loading={save.isPending} onClick={submit}>{decl ? "Save changes" : "Save declaration"}</Button>
      <p className="px-2 pb-2 text-center text-[12px] text-muted">Keep your proofs (receipts, rent agreement) handy — HR may ask for them before year-end.</p>
    </div>
  );
}
