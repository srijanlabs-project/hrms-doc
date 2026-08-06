import type { ColumnDef } from "../../../platform/excel/excel-template.types";
import { ACCRUAL_FREQUENCIES, LEAVE_POLICY_SCOPES, LEAVE_TYPES } from "./create-leave-policy.dto";

/** "All upload" gap closure — LeavePolicy Excel template/parser column definitions, kept beside CreateLeavePolicyDto. */
export const LEAVE_POLICY_IMPORT_COLUMNS: ColumnDef[] = [
  {
    key: "leaveType",
    header: "Leave Type",
    required: true,
    example: "Annual",
    enumValues: LEAVE_TYPES,
    friendlyHint: `one of: ${LEAVE_TYPES.join(", ")}`,
  },
  {
    key: "name",
    header: "Name",
    required: true,
    example: "Annual Leave",
    friendlyHint: "a short descriptive name (2-60 characters)",
  },
  {
    key: "annualDays",
    header: "Annual Days",
    required: true,
    example: 18,
    friendlyHint: "a positive number of days",
  },
  {
    key: "carryForwardCapDays",
    header: "Carry Forward Cap Days",
    required: false,
    friendlyHint: "the maximum number of unused days that can carry forward (0 or more)",
  },
  {
    key: "sandwichRuleEnabled",
    header: "Sandwich Rule Enabled",
    required: false,
    example: "false",
    enumValues: ["true", "false"],
    friendlyHint: "true or false",
  },
  {
    key: "scope",
    header: "Applies To",
    required: false,
    example: "Tenant",
    enumValues: LEAVE_POLICY_SCOPES,
    friendlyHint: `one of: ${LEAVE_POLICY_SCOPES.join(", ")} (defaults to Tenant, meaning the whole company)`,
  },
  {
    key: "scopeId",
    header: "Applies To ID",
    required: false,
    friendlyHint: "the internal ID of the Grade/Designation/Department this policy applies to",
    note: "Required when Applies To is Grade, Designation, or Department. Advanced — leave blank for Tenant-wide.",
  },
  {
    key: "asDraft",
    header: "Save As Draft",
    required: false,
    example: "false",
    enumValues: ["true", "false"],
    friendlyHint: "true or false — true creates this policy unpublished, so it won't take effect yet",
  },
  {
    key: "accrualFrequency",
    header: "Accrual Frequency",
    required: false,
    enumValues: ACCRUAL_FREQUENCIES,
    friendlyHint: `one of: ${ACCRUAL_FREQUENCIES.join(", ")} (leave blank for no automatic accrual)`,
  },
  {
    key: "accrualDaysPerPeriod",
    header: "Accrual Days Per Period",
    required: false,
    friendlyHint: "a positive number of days — required when Accrual Frequency is set",
  },
];
