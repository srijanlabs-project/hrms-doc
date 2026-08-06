import { apiRequest } from "./http";
import type {
  CorporateCard,
  CorporateCardTransaction,
  CreateCardTransactionInput,
  CreateCorporateCardInput,
  CreateExpenseClaimInput,
  CreateExpensePolicyInput,
  ExpenseClaim,
  ExpensePolicy,
} from "./types";

export function listExpensePolicies(): Promise<ExpensePolicy[]> {
  return apiRequest<ExpensePolicy[]>("/expense/expense-policies");
}

export function createExpensePolicy(input: CreateExpensePolicyInput): Promise<ExpensePolicy> {
  return apiRequest<ExpensePolicy>("/expense/expense-policies", { method: "POST", body: JSON.stringify(input) });
}

export function listMyExpenseClaims(): Promise<ExpenseClaim[]> {
  return apiRequest<ExpenseClaim[]>("/expense/claims/my");
}

export function listTeamExpenseClaims(): Promise<ExpenseClaim[]> {
  return apiRequest<ExpenseClaim[]>("/expense/claims/team");
}

export function listAllExpenseClaims(): Promise<ExpenseClaim[]> {
  return apiRequest<ExpenseClaim[]>("/expense/claims/all");
}

export function createExpenseClaim(input: CreateExpenseClaimInput): Promise<ExpenseClaim> {
  return apiRequest<ExpenseClaim>("/expense/claims", { method: "POST", body: JSON.stringify(input) });
}

export function approveExpenseClaim(id: string, note?: string): Promise<ExpenseClaim> {
  return apiRequest<ExpenseClaim>(`/expense/claims/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) });
}

export function rejectExpenseClaim(id: string, note?: string): Promise<ExpenseClaim> {
  return apiRequest<ExpenseClaim>(`/expense/claims/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) });
}

export function cancelExpenseClaim(id: string): Promise<{ cancelled: true }> {
  return apiRequest(`/expense/claims/${id}/cancel`, { method: "POST" });
}

export function markExpenseClaimPaid(id: string): Promise<ExpenseClaim> {
  return apiRequest<ExpenseClaim>(`/expense/claims/${id}/mark-paid`, { method: "POST" });
}

/** "Corporate card reconciliation" catalog gap closure. */
export function createCorporateCard(input: CreateCorporateCardInput): Promise<CorporateCard> {
  return apiRequest<CorporateCard>("/expense/corporate-cards", { method: "POST", body: JSON.stringify(input) });
}

export function listCorporateCards(): Promise<CorporateCard[]> {
  return apiRequest<CorporateCard[]>("/expense/corporate-cards");
}

export function recordCardTransaction(cardId: string, input: CreateCardTransactionInput): Promise<CorporateCardTransaction> {
  return apiRequest<CorporateCardTransaction>(`/expense/corporate-cards/${cardId}/transactions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listCardTransactions(status?: string): Promise<CorporateCardTransaction[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiRequest<CorporateCardTransaction[]>(`/expense/corporate-cards/transactions${query}`);
}

export function matchCardTransaction(transactionId: string, expenseClaimId: string): Promise<CorporateCardTransaction> {
  return apiRequest<CorporateCardTransaction>(`/expense/corporate-cards/transactions/${transactionId}/match`, {
    method: "POST",
    body: JSON.stringify({ expenseClaimId }),
  });
}
