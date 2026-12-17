/**
 * Entity types that custom fields / dynamic forms can attach to.
 *
 * Storage is generic: CustomFieldDefinition.entityType + CustomFieldValue.recordId (a plain UUID of
 * the row in the entity's own table). An entity type is therefore supported when (a) it has a
 * tenant-scoped table with a UUID id we can verify a record against, and (b) an admin-facing
 * record id exists to key values by. Types that fail that are listed in UNSUPPORTED_ENTITY_TYPES
 * with the reason, instead of being accepted and silently orphaning values.
 */
export const CUSTOM_FIELD_ENTITY_TYPES = ["Employee", "Candidate", "Asset", "Visitor", "ExpenseClaim"] as const;
export type CustomFieldEntityType = (typeof CUSTOM_FIELD_ENTITY_TYPES)[number];

export const CUSTOM_FIELD_ENTITY_LABELS: Record<CustomFieldEntityType, string> = {
  Employee: "Employee",
  Candidate: "Candidate",
  Asset: "Asset",
  Visitor: "Visitor",
  ExpenseClaim: "Expense claim",
};

/** Entity types we were asked about / that users might expect, but that have no custom-field storage path. */
export const UNSUPPORTED_ENTITY_TYPES: readonly { entityType: string; reason: string }[] = [
  { entityType: "LeaveRequest", reason: "Not enabled: leave requests are approval-driven records; custom values would not appear in the leave workflow." },
  { entityType: "PayrollRun", reason: "Not enabled: payroll runs are computed records; free-form fields on them are not supported." },
];

export const isCustomFieldEntityType = (value: string): value is CustomFieldEntityType =>
  (CUSTOM_FIELD_ENTITY_TYPES as readonly string[]).includes(value);
