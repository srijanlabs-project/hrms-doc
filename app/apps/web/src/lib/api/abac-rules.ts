import { apiRequest } from "./http";

export const ABAC_OPERATORS = ["Equals", "NotEquals", "In"] as const;
export type AbacOperator = (typeof ABAC_OPERATORS)[number];
export type AbacEffect = "Allow" | "Deny";

export interface AbacRule {
  id: string;
  name: string;
  resourceType: string;
  attribute: string;
  operator: AbacOperator;
  value: string;
  effect: AbacEffect;
  isSystemRule: boolean;
  createdAt: string;
}

export interface AbacRuleInput {
  name: string;
  resourceType: string;
  attribute: string;
  operator: AbacOperator;
  value: string;
  effect: AbacEffect;
}

export function listAbacRules(): Promise<AbacRule[]> {
  return apiRequest("/security/abac-rules");
}

export function createAbacRule(input: AbacRuleInput): Promise<AbacRule> {
  return apiRequest("/security/abac-rules", { method: "POST", body: JSON.stringify(input) });
}

export function deleteAbacRule(id: string): Promise<void> {
  return apiRequest(`/security/abac-rules/${id}`, { method: "DELETE" });
}
