import { ValidationAppError } from "../../platform/errors/errors";

export interface RuleShape {
  workflowType: string;
  matchScope: string;
  matchScopeId?: string | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  steps: { stepOrder: number; stepType: string; roleName?: string | null }[];
}

/** Cross-field checks the DTO decorators can't express. Throws a 422 with per-field errors. */
export function assertValidRuleShape(rule: RuleShape): void {
  const errors: { field: string; code: string; message: string }[] = [];

  if (rule.matchScope !== "Tenant" && !rule.matchScopeId) {
    errors.push({ field: "matchScopeId", code: "REQUIRED", message: `A ${rule.matchScope} rule needs matchScopeId.` });
  }
  if (rule.minAmount != null && rule.maxAmount != null && rule.maxAmount <= rule.minAmount) {
    errors.push({ field: "maxAmount", code: "INVALID_RANGE", message: "Maximum amount must be greater than the minimum amount." });
  }
  const orders = rule.steps.map((s) => s.stepOrder);
  if (new Set(orders).size !== orders.length) {
    errors.push({ field: "steps", code: "DUPLICATE_ORDER", message: "Each step needs a unique order number." });
  }
  rule.steps.forEach((s, i) => {
    if (s.stepType === "Role" && !s.roleName?.trim()) {
      errors.push({ field: `steps.${i}.roleName`, code: "REQUIRED", message: "A Role step needs a role name." });
    }
  });

  if (errors.length > 0) throw new ValidationAppError(errors);
}
