import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Clock, Eye, EyeOff, IdCard, Landmark, Lock, Plus, ShieldCheck, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, ListCard, ListRow, Notice, Screen, SectionTitle, Skeleton, useToast } from "@/ui/kit";
import { InfoRow } from "@/ui/extras";
import { asArray, errorText } from "./support-kit";
import { storeKey, usePersisted } from "./local-store";
import { REQUESTS_MAX, REQUESTS_TTL_MS, formatRevealed, idTypeLabel, type BankAcct, type FiledRequest, type IdentityDoc, type IdentityFinance } from "./identity-model";
import { BankChangeSheet, IDENTITY_KEY, IdentityChangeSheet } from "./ChangeRequestSheets";

/** A revealed value is shown for this long, then masked again (also masked the moment the app is backgrounded). */
const REVEAL_SECONDS = 15;

/**
 * Masked number with an explicit reveal. The real value lives only in this component's state:
 * not in the query cache, not in storage, not in toasts. POST …/identity-finance/reveal is audited server-side.
 */
function SensitiveNumber({ masked, label, kind, recordType, recordId, idType }: { masked: string; label: string; kind: "id" | "bank"; recordType: "IdentityDocument" | "BankAccount"; recordId: string; idType: string }) {
  const { me } = useAuth();
  const toast = useToast();
  const [value, setValue] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);

  const hide = useCallback(() => {
    setValue(null);
    setLeft(0);
  }, []);

  useEffect(() => {
    if (value === null) return;
    const timer = window.setInterval(() => setLeft((s) => s - 1), 1000);
    const onVisibility = () => document.hidden && hide();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [value, hide]);

  useEffect(() => {
    if (value !== null && left <= 0) hide();
  }, [left, value, hide]);

  const reveal = async () => {
    if (!me) return;
    setBusy(true);
    try {
      const r = await apiPost<{ field: string; value: string }>(`/people/employees/${me.employee.id}/identity-finance/reveal`, { recordType, recordId });
      setValue(r.value);
      setLeft(REVEAL_SECONDS);
    } catch (e) {
      toast.error(errorText(e, `Couldn't show the ${label.toLowerCase()}.`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p aria-live="polite" className={`truncate font-mono text-[16px] font-semibold tracking-wide ${value ? "text-ink" : "text-ink/80"}`}>
          {value ? formatRevealed(kind, idType, value) : masked}
        </p>
        {value && <p className="text-[11px] text-muted">Hides in {Math.max(left, 0)}s</p>}
      </div>
      <button
        aria-label={value ? `Hide ${label}` : `Show ${label}`}
        disabled={busy}
        onClick={() => (value ? hide() : void reveal())}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100/70 text-brand-800 active:bg-brand-200 disabled:opacity-50"
      >
        {value ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}

const idTone = (s: string): "green" | "amber" | "red" | "gray" => (s === "Verified" || s === "Active" ? "green" : s === "Expired" ? "red" : s === "Pending" ? "amber" : "gray");
const idStatus = (s: string) => (s === "Pending" ? "Awaiting verification" : s);

export function IdentityScreen() {
  const { me } = useAuth();
  const nav = useNavigate();
  const employeeId = me?.employee.id;
  const [idSheet, setIdSheet] = useState<{ open: boolean; docId: string | null }>({ open: false, docId: null });
  const [bankSheet, setBankSheet] = useState(false);
  const filed = usePersisted<FiledRequest[]>(storeKey(employeeId, "changeRequests"), []);

  const q = useQuery({
    queryKey: IDENTITY_KEY(employeeId),
    enabled: !!employeeId,
    refetchOnMount: "always",
    // Keep only what we render (the API masks PAN/UAN/PF/ESIC, but there is no reason to hold them here).
    queryFn: async (): Promise<IdentityFinance> => {
      const raw = await apiGet<IdentityFinance>(`/people/employees/${employeeId}/identity-finance`);
      return {
        identityDocuments: asArray(raw.identityDocuments),
        bankAccounts: asArray(raw.bankAccounts),
        taxProfile: raw.taxProfile ? { taxRegime: raw.taxProfile.taxRegime, regimeElectedForFy: raw.taxProfile.regimeElectedForFy } : null,
      };
    },
  });

  const docs: IdentityDoc[] = q.data?.identityDocuments ?? [];
  const banks: BankAcct[] = q.data?.bankAccounts ?? [];

  // Tidy the local request list: drop entries older than 60 days.
  useEffect(() => {
    if (!filed.ready) return;
    if (filed.value.some((r) => Date.now() - new Date(r.at).getTime() > REQUESTS_TTL_MS)) filed.update((l) => l.filter((r) => Date.now() - new Date(r.at).getTime() <= REQUESTS_TTL_MS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filed.ready]);

  /** Applied = HR approved it: the document row changed after we filed, or a bank account was created after we filed. */
  const applied = useMemo(() => {
    const out = new Set<string>();
    for (const r of filed.value) {
      const at = new Date(r.at).getTime();
      if (r.kind === "identity" && docs.some((d) => d.id === r.targetId && new Date(d.updatedAt).getTime() > at)) out.add(r.id);
      if (r.kind === "bank" && banks.some((b) => new Date(b.createdAt).getTime() > at)) out.add(r.id);
    }
    return out;
  }, [filed.value, docs, banks]);

  const record = (r: FiledRequest) => filed.update((l) => [r, ...l.filter((x) => x.id !== r.id)].slice(0, REQUESTS_MAX));

  return (
    <Screen title="ID & bank details" back>
      <Notice tone="green" icon={<ShieldCheck size={18} />}>
        <p className="font-semibold">Changes need HR approval</p>
        <p className="mt-0.5">Numbers stay hidden until you tap the eye. You can't edit ID or bank details directly: send a change request with proof and HR approves it. Until then, your current details stay in use.</p>
      </Notice>

      {q.isLoading || !employeeId ? (
        <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-20" /></div>
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <SectionTitle>ID documents</SectionTitle>
          {docs.length === 0 ? (
            <EmptyState icon={<IdCard size={26} />} title="No ID numbers on file" hint="HR adds ID numbers (PAN, Aadhaar and so on) to your record. You can upload a scan under My documents." action={<Button variant="secondary" size="sm" onClick={() => nav("/documents?tab=mine")}>Go to My documents</Button>} />
          ) : (
            docs.map((d) => (
              <Card key={d.id} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><IdCard size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{idTypeLabel(d.documentType)}</p>
                    {d.expiryDate && <p className="text-[12px] text-muted">Expires {fmtDate(d.expiryDate)}</p>}
                  </div>
                  <Badge tone={idTone(d.status)}>{idStatus(d.status)}</Badge>
                </div>
                <SensitiveNumber masked={d.documentNumber} label={`${idTypeLabel(d.documentType)} number`} kind="id" recordType="IdentityDocument" recordId={d.id} idType={d.documentType} />
                <Button block variant="secondary" size="sm" onClick={() => setIdSheet({ open: true, docId: d.id })}>Request a correction</Button>
              </Card>
            ))
          )}

          <SectionTitle>Bank accounts</SectionTitle>
          {banks.length === 0 ? (
            <EmptyState icon={<Landmark size={26} />} title="No bank account on file" hint="Salary is paid to the account on your record. Add one with proof and HR will verify it." />
          ) : (
            banks.map((b) => (
              <Card key={b.id} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700"><Landmark size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{b.bankName}</p>
                    <p className="truncate text-[12px] text-muted">{b.accountHolderName}</p>
                  </div>
                  {b.isPrimary && <Badge tone="green">Salary account</Badge>}
                </div>
                <SensitiveNumber masked={b.accountNumber} label={`${b.bankName} account number`} kind="bank" recordType="BankAccount" recordId={b.id} idType="" />
                {(b.ifscCode || b.branchName) && <p className="text-[13px] text-muted">{[b.ifscCode, b.branchName].filter(Boolean).join(" · ")}</p>}
              </Card>
            ))
          )}
          <Button block variant="outline" onClick={() => setBankSheet(true)}><Plus size={18} /> {banks.length ? "Change bank account" : "Add bank account"}</Button>

          {q.data?.taxProfile?.taxRegime && (
            <>
              <SectionTitle>Tax</SectionTitle>
              <ListCard>
                <InfoRow icon={<Banknote size={18} />} label="Tax regime" value={`${q.data.taxProfile.taxRegime}${q.data.taxProfile.regimeElectedForFy ? ` · FY ${q.data.taxProfile.regimeElectedForFy}` : ""}`} />
              </ListCard>
            </>
          )}

          {filed.value.length > 0 && (
            <>
              <SectionTitle>Your change requests</SectionTitle>
              <ListCard>
                {filed.value.map((r) => {
                  const done = applied.has(r.id);
                  return (
                    <ListRow
                      key={r.id}
                      icon={done ? <ShieldCheck size={18} /> : <Clock size={18} />}
                      title={r.label}
                      subtitle={`Sent ${fmtDate(r.at)}`}
                      chevron={false}
                      meta={
                        <div className="flex items-center gap-1">
                          <Badge tone={done ? "green" : "amber"}>{done ? "Applied ✓" : "Awaiting HR"}</Badge>
                          <button aria-label={`Dismiss ${r.label} request`} onClick={() => filed.update((l) => l.filter((x) => x.id !== r.id))} className="grid h-11 w-9 place-items-center text-muted"><X size={16} /></button>
                        </div>
                      }
                    />
                  );
                })}
              </ListCard>
              <p className="flex gap-2 px-1 text-xs text-muted"><Lock size={14} className="mt-0.5 shrink-0" /> Requests show "Applied" once HR approves and your record changes. If HR rejects one, it stays here as awaiting: ask HR if it's been a while.</p>
            </>
          )}
        </>
      )}

      <IdentityChangeSheet open={idSheet.open} onClose={() => setIdSheet({ open: false, docId: null })} docs={docs} preselect={idSheet.docId} onFiled={record} />
      <BankChangeSheet open={bankSheet} onClose={() => setBankSheet(false)} accounts={banks} onFiled={record} />
    </Screen>
  );
}
