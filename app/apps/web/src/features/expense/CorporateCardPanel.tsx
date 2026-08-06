import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listEmployees } from "../../lib/api/employees";
import {
  createCorporateCard,
  listAllExpenseClaims,
  listCardTransactions,
  listCorporateCards,
  matchCardTransaction,
  recordCardTransaction,
} from "../../lib/api/expense";
import { ApiError } from "../../lib/api/http";

/** "Corporate card reconciliation" catalog gap closure — admin-entered cards/transactions (no live bank feed), matched against ExpenseClaim rows. */
export function CorporateCardPanel() {
  const queryClient = useQueryClient();
  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });
  const cards = useQuery({ queryKey: ["corporate-cards"], queryFn: listCorporateCards });
  const transactions = useQuery({ queryKey: ["card-transactions"], queryFn: () => listCardTransactions() });
  const claims = useQuery({ queryKey: ["expense-claims-all-for-match"], queryFn: listAllExpenseClaims });

  const [employeeId, setEmployeeId] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [issuer, setIssuer] = useState("");
  const createCardMutation = useMutation({
    mutationFn: () => createCorporateCard({ employeeId, cardLastFour, issuer }),
    onSuccess: () => {
      setCardLastFour("");
      setIssuer("");
      void queryClient.invalidateQueries({ queryKey: ["corporate-cards"] });
    },
  });

  const [cardId, setCardId] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const recordMutation = useMutation({
    mutationFn: () => recordCardTransaction(cardId, { transactionDate, amount: Number(amount), merchant: merchant || undefined }),
    onSuccess: () => {
      setTransactionDate("");
      setAmount("");
      setMerchant("");
      void queryClient.invalidateQueries({ queryKey: ["card-transactions"] });
    },
  });

  const [matchClaimId, setMatchClaimId] = useState<Record<string, string>>({});
  const matchMutation = useMutation({
    mutationFn: ({ transactionId, expenseClaimId }: { transactionId: string; expenseClaimId: string }) =>
      matchCardTransaction(transactionId, expenseClaimId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["card-transactions"] }),
  });

  const error = [createCardMutation, recordMutation, matchMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  return (
    <Card title="Corporate Card Reconciliation">
      <p className="mb-3 text-xs text-ink-faint">
        No live bank feed — cards and transactions are admin-entered here, then matched against expense claims.
      </p>
      {error && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{error}</p>}

      <form
        className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          createCardMutation.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Employee</span>
          <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="input w-48">
            <option value="">Select employee</option>
            {employees.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.legalName}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Card last 4</span>
          <input required maxLength={4} value={cardLastFour} onChange={(e) => setCardLastFour(e.target.value)} className="input w-20" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Issuer</span>
          <input required value={issuer} onChange={(e) => setIssuer(e.target.value)} className="input w-32" />
        </label>
        <button
          type="submit"
          disabled={createCardMutation.isPending}
          className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-surface-hover disabled:opacity-60"
        >
          {createCardMutation.isPending ? "Adding…" : "Add Card"}
        </button>
      </form>

      <ul className="mb-4 flex flex-wrap gap-2 border-b border-border pb-4">
        {cards.data?.map((c) => (
          <li key={c.id}>
            <Badge tone="neutral">
              •••• {c.cardLastFour} ({c.issuer})
            </Badge>
          </li>
        ))}
        {cards.data?.length === 0 && <p className="text-xs text-ink-faint">No cards on file yet.</p>}
      </ul>

      <form
        className="mb-4 flex flex-wrap items-end gap-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          recordMutation.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Card</span>
          <select required value={cardId} onChange={(e) => setCardId(e.target.value)} className="input w-40">
            <option value="">Select card</option>
            {cards.data?.map((c) => (
              <option key={c.id} value={c.id}>
                •••• {c.cardLastFour}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Date</span>
          <input required type="date" value={transactionDate} onChange={(e) => setTransactionDate(e.target.value)} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Amount</span>
          <input required type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="input w-28" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Merchant</span>
          <input value={merchant} onChange={(e) => setMerchant(e.target.value)} className="input w-40" />
        </label>
        <button
          type="submit"
          disabled={recordMutation.isPending}
          className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-surface-hover disabled:opacity-60"
        >
          {recordMutation.isPending ? "Recording…" : "Record Transaction"}
        </button>
      </form>

      <ul className="space-y-2">
        {transactions.data?.map((t) => (
          <li key={t.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                •••• {t.card.cardLastFour} · ₹{t.amount} · {t.merchant ?? "—"} ·{" "}
                <span className="text-xs text-ink-faint">{new Date(t.transactionDate).toLocaleDateString("en-IN")}</span>
              </span>
              <Badge tone={t.status === "Matched" ? "positive" : t.status === "Disputed" ? "negative" : "warning"}>{t.status}</Badge>
            </div>
            {t.status === "Unmatched" && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  value={matchClaimId[t.id] ?? ""}
                  onChange={(e) => setMatchClaimId((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  className="input h-7 w-56 py-0 text-xs"
                >
                  <option value="">Select claim to match</option>
                  {claims.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.employee.legalName} · {c.category} · ₹{c.amount}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!matchClaimId[t.id] || matchMutation.isPending}
                  onClick={() => matchMutation.mutate({ transactionId: t.id, expenseClaimId: matchClaimId[t.id] })}
                  className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover disabled:opacity-50"
                >
                  Match
                </button>
              </div>
            )}
          </li>
        ))}
        {transactions.data?.length === 0 && <p className="text-sm text-ink-faint">No card transactions recorded yet.</p>}
      </ul>
    </Card>
  );
}
