import type { ValidationError } from "class-validator";
import type { ColumnDef } from "./excel-template.types";

/**
 * "Preview should show pass/error with plain-language error definitions, not
 * technical" gap closure. Translates class-validator's ValidationError[]
 * (regex-y, decorator-shaped constraint strings) into a short, non-technical
 * message per field, reusing each column's own friendlyHint rather than the
 * raw constraint text.
 */
export function translateValidationErrors(
  errors: ValidationError[],
  columns: ColumnDef[],
): { field: string; message: string }[] {
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const messages: { field: string; message: string }[] = [];

  for (const error of errors) {
    const column = byKey.get(error.property);
    const constraints = Object.keys(error.constraints ?? {});
    const value = error.value;

    if (!column) {
      const fallback = Object.values(error.constraints ?? {}).join("; ") || "This value isn't valid.";
      messages.push({ field: error.property, message: fallback });
      continue;
    }

    const isMissingRequired =
      (value === undefined || value === null || value === "") &&
      constraints.some((c) => c === "isNotEmpty" || c === "isDefined");

    if (isMissingRequired) {
      messages.push({ field: column.header, message: `${column.header} is required.` });
      continue;
    }

    messages.push({
      field: column.header,
      message: `${column.header} should be ${column.friendlyHint}. You entered: '${value ?? ""}'.`,
    });
  }

  return messages;
}

/** A business-rule failure (e.g. an unresolved code lookup) rather than a structural class-validator one. */
export function friendlyLookupError(entityLabel: string, fieldHeader: string, code: string): { field: string; message: string } {
  return { field: fieldHeader, message: `No ${entityLabel} found with the code '${code}'.` };
}
