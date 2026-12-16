import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import {
  addBankAccount,
  applySalaryRevision,
  approveSalaryRevision,
  getIdentityFinance,
  listInvestmentDeclarations,
  listSalaryRevisions,
  proposeSalaryRevision,
  rejectSalaryRevision,
  requestBankAccountChange,
  revealSensitiveField,
  upsertInvestmentDeclaration,
  upsertTaxProfile,
} from "../../lib/api/people-extras";

function currentFinancialYear(): string {
  const now = new Date();
  const startYear = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

function statusTone(status: string) {
  if (status === "Applied") return "positive" as const;
  if (status === "Approved") return "info" as const;
  if (status === "Rejected") return "negative" as const;
  return "warning" as const;
}

/** Consolidates salary revision (ad-hoc, separate from merit cycles), bank accounts, and tax information. */
export function CompensationTab({ employeeId, isAdmin }: { employeeId: string; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const revisions = useQuery({ queryKey: ["salary-revisions", employeeId], queryFn: () => listSalaryRevisions(employeeId) });
  const identityFinance = useQuery({ queryKey: ["identity-finance", employeeId], queryFn: () => getIdentityFinance(employeeId) });

  const [proposedMonthlyBasic, setProposedMonthlyBasic] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [reason, setReason] = useState("");

  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");

  const [panNumber, setPanNumber] = useState("");

  const financialYear = currentFinancialYear();
  const declarations = useQuery({
    queryKey: ["investment-declarations", employeeId],
    queryFn: () => listInvestmentDeclarations(employeeId),
  });
  const currentDeclaration = declarations.data?.find((d) => d.financialYear === financialYear);
  const [section80C, setSection80C] = useState("");
  const [section80D, setSection80D] = useState("");
  const [section80G, setSection80G] = useState("");
  const [rentPaidMonthly, setRentPaidMonthly] = useState("");
  const [isMetroCity, setIsMetroCity] = useState(false);

  const invalidateRevisions = () => queryClient.invalidateQueries({ queryKey: ["salary-revisions", employeeId] });
  const invalidateFinance = () => queryClient.invalidateQueries({ queryKey: ["identity-finance", employeeId] });
  const invalidateDeclarations = () => queryClient.invalidateQueries({ queryKey: ["investment-declarations", employeeId] });

  const proposeMutation = useMutation({
    mutationFn: () => proposeSalaryRevision(employeeId, { proposedMonthlyBasic: Number(proposedMonthlyBasic), effectiveDate, reason: reason || undefined }),
    onSuccess: () => {
      invalidateRevisions();
      setProposedMonthlyBasic("");
      setEffectiveDate("");
      setReason("");
    },
  });
  const approveMutation = useMutation({ mutationFn: (id: string) => approveSalaryRevision(id), onSuccess: invalidateRevisions });
  const rejectMutation = useMutation({ mutationFn: (id: string) => rejectSalaryRevision(id), onSuccess: invalidateRevisions });
  const applyMutation = useMutation({ mutationFn: (id: string) => applySalaryRevision(id), onSuccess: invalidateRevisions });

  const [revealedAccountIds, setRevealedAccountIds] = useState<Record<string, string>>({});
  const revealAccountMutation = useMutation({
    mutationFn: (recordId: string) => revealSensitiveField(employeeId, "BankAccount", recordId),
    onSuccess: (result, recordId) => setRevealedAccountIds((prev) => ({ ...prev, [recordId]: result.value })),
  });

  const bankMutation = useMutation({
    mutationFn: () => addBankAccount(employeeId, { accountHolderName, accountNumber, bankName }),
    onSuccess: () => {
      invalidateFinance();
      setAccountHolderName("");
      setAccountNumber("");
      setBankName("");
    },
  });

  const [changeRequestSubmitted, setChangeRequestSubmitted] = useState(false);
  const bankChangeRequestMutation = useMutation({
    mutationFn: () => requestBankAccountChange(employeeId, { accountHolderName, accountNumber, bankName }),
    onSuccess: () => {
      setAccountHolderName("");
      setAccountNumber("");
      setBankName("");
      setChangeRequestSubmitted(true);
    },
  });

  const taxMutation = useMutation({
    mutationFn: () => upsertTaxProfile(employeeId, { panNumber }),
    onSuccess: invalidateFinance,
  });

  const declarationMutation = useMutation({
    mutationFn: () =>
      upsertInvestmentDeclaration(employeeId, {
        financialYear,
        section80C: section80C ? Number(section80C) : undefined,
        section80D: section80D ? Number(section80D) : undefined,
        section80G: section80G ? Number(section80G) : undefined,
        rentPaidMonthly: rentPaidMonthly ? Number(rentPaidMonthly) : undefined,
        isMetroCity,
      }),
    onSuccess: invalidateDeclarations,
  });

  return (
    <div className="space-y-4">
      {isAdmin && (
        <Card title="Propose Salary Revision">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              proposeMutation.mutate();
            }}
          >
            <input
              required
              type="number"
              placeholder="Proposed Monthly Basic (₹)"
              value={proposedMonthlyBasic}
              onChange={(e) => setProposedMonthlyBasic(e.target.value)}
              className="input w-52"
            />
            <input required type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="input" />
            <input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="input flex-1 basis-40" />
            <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover">
              Propose
            </button>
          </form>
        </Card>
      )}

      <Card title="Salary Revisions">
        <ul className="space-y-2">
          {revisions.data?.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-medium">₹{r.proposedMonthlyBasic.toLocaleString("en-IN")}</span> effective{" "}
                  {new Date(r.effectiveDate).toLocaleDateString("en-IN")} <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.reason && <p className="mt-1 text-xs text-ink-faint">{r.reason}</p>}
                </div>
                {isAdmin && r.status === "Proposed" && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => approveMutation.mutate(r.id)}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectMutation.mutate(r.id)}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
                    >
                      Reject
                    </button>
                  </div>
                )}
                {isAdmin && r.status === "Approved" && (
                  <button
                    type="button"
                    onClick={() => applyMutation.mutate(r.id)}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Apply
                  </button>
                )}
              </div>
            </li>
          ))}
          {revisions.data?.length === 0 && <p className="text-xs text-ink-faint">No salary revisions yet.</p>}
        </ul>
      </Card>

      <Card title="Bank Accounts">
        <form
          className="mb-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            bankMutation.mutate();
          }}
        >
          <input required placeholder="Account Holder" value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} className="input" />
          <input required placeholder="Account Number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="input" />
          <input required placeholder="Bank Name" value={bankName} onChange={(e) => setBankName(e.target.value)} className="input" />
          <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover">
            Add Account
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => bankChangeRequestMutation.mutate()}
              className="rounded-lg border border-dashed border-border px-3 py-1.5 text-xs font-semibold text-ink-muted hover:bg-surface-hover"
              title="Requires a different admin to approve before it takes effect"
            >
              Request Change (Maker-Checker)
            </button>
          )}
        </form>
        {changeRequestSubmitted && (
          <p className="mb-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            Change request submitted — a different admin must approve it before it takes effect.
          </p>
        )}
        <ul className="space-y-1">
          {identityFinance.data?.bankAccounts.map((b) => (
            <li key={b.id} className="rounded-lg border border-border p-2 text-sm">
              {b.bankName} · <span className="font-mono">{revealedAccountIds[b.id] ?? b.accountNumber}</span>{" "}
              {!revealedAccountIds[b.id] && (
                <button
                  type="button"
                  onClick={() => revealAccountMutation.mutate(b.id)}
                  className="text-xs text-primary hover:underline"
                >
                  Reveal
                </button>
              )}{" "}
              {b.isPrimary && <Badge tone="info">Primary</Badge>}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Tax Profile">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            taxMutation.mutate();
          }}
        >
          <input
            placeholder={identityFinance.data?.taxProfile?.panNumber ? `PAN on file: ${identityFinance.data.taxProfile.panNumber} (type to replace)` : "PAN Number"}
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value)}
            className="input"
          />
          <button type="submit" disabled={!panNumber.trim()} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover disabled:opacity-50">
            Save
          </button>
        </form>
      </Card>

      <Card title={`Investment Declaration (FY ${financialYear})`}>
        {currentDeclaration && (
          <p className="mb-3 text-xs text-ink-faint">
            Status: <Badge tone={currentDeclaration.status === "Verified" ? "positive" : "warning"}>{currentDeclaration.status}</Badge>
          </p>
        )}
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            declarationMutation.mutate();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Section 80C (₹)</span>
            <input
              type="number"
              defaultValue={currentDeclaration?.section80C ?? ""}
              onChange={(e) => setSection80C(e.target.value)}
              className="input w-32"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Section 80D (₹)</span>
            <input
              type="number"
              defaultValue={currentDeclaration?.section80D ?? ""}
              onChange={(e) => setSection80D(e.target.value)}
              className="input w-32"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Section 80G (₹)</span>
            <input
              type="number"
              defaultValue={currentDeclaration?.section80G ?? ""}
              onChange={(e) => setSection80G(e.target.value)}
              className="input w-32"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Rent Paid / Month (₹)</span>
            <input
              type="number"
              defaultValue={currentDeclaration?.rentPaidMonthly ?? ""}
              onChange={(e) => setRentPaidMonthly(e.target.value)}
              className="input w-36"
            />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              defaultChecked={currentDeclaration?.isMetroCity ?? false}
              onChange={(e) => setIsMetroCity(e.target.checked)}
            />
            Metro city
          </label>
          <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover">
            Save Declaration
          </button>
        </form>
      </Card>
    </div>
  );
}
