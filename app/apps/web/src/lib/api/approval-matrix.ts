import { apiRequest } from "./http";

export const WORKFLOW_TYPES = ["LeaveApproval", "ExpenseApproval"] as const;
export type WorkflowType = (typeof WORKFLOW_TYPES)[number];
export const MATCH_SCOPES = ["Tenant", "Grade", "Designation"] as const;
export type MatchScope = (typeof MATCH_SCOPES)[number];
export const STEP_TYPES = ["DirectManager", "SkipLevelManager", "Role"] as const;
export type StepType = (typeof STEP_TYPES)[number];

export interface ApprovalMatrixStep {
  id: string;
  stepOrder: number;
  stepType: StepType;
  roleName: string | null;
}

export interface ApprovalMatrixRule {
  id: string;
  workflowType: WorkflowType;
  matchScope: MatchScope;
  matchScopeId: string | null;
  minAmount: number | null;
  maxAmount: number | null;
  status: string;
  createdAt: string;
  steps: ApprovalMatrixStep[];
}

export interface ApprovalMatrixRuleInput {
  workflowType: WorkflowType;
  matchScope: MatchScope;
  matchScopeId?: string;
  minAmount?: number;
  maxAmount?: number;
  steps: { stepOrder: number; stepType: StepType; roleName?: string }[];
}

export function listApprovalMatrixRules(): Promise<ApprovalMatrixRule[]> {
  return apiRequest("/approval-matrix/rules");
}

export function createApprovalMatrixRule(input: ApprovalMatrixRuleInput): Promise<ApprovalMatrixRule> {
  return apiRequest("/approval-matrix/rules", { method: "POST", body: JSON.stringify(input) });
}

export interface ApprovalMatrixRuleUpdate {
  matchScope?: MatchScope;
  matchScopeId?: string | null;
  /** null clears the band edge. */
  minAmount?: number | null;
  maxAmount?: number | null;
  status?: "Active" | "Archived";
  /** Replaces the whole step list; refused while requests are mid-approval on the rule. */
  steps?: { stepOrder: number; stepType: StepType; roleName?: string }[];
}

/** org_admin only. */
export function updateApprovalMatrixRule(id: string, input: ApprovalMatrixRuleUpdate): Promise<ApprovalMatrixRule> {
  return apiRequest(`/approval-matrix/rules/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

/** org_admin only; refused while requests are mid-approval on the rule. */
export function deleteApprovalMatrixRule(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/approval-matrix/rules/${id}`, { method: "DELETE" });
}
