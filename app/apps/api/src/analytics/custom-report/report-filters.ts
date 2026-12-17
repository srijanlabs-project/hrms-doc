export type ReportFilterValue = string | number | boolean | null;
export type ReportFilters = Record<string, ReportFilterValue>;

export type FilterParseResult = { ok: true; filters: ReportFilters | undefined } | { ok: false; message: string };

function isPrimitive(v: unknown): v is ReportFilterValue {
  return v === null || typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
}

/**
 * Filters are equality-only on allowlisted scalar fields. Nested objects/arrays would be
 * interpreted by Prisma as operators ({ contains, not, in, ... }) — reject anything that
 * is not a plain object of primitives.
 */
export function validateFilterValues(filters: unknown): FilterParseResult {
  if (filters === undefined) return { ok: true, filters: undefined };
  if (filters === null || typeof filters !== "object" || Array.isArray(filters)) {
    return { ok: false, message: "Filters must be an object of field/value pairs." };
  }
  for (const [key, value] of Object.entries(filters)) {
    if (!isPrimitive(value)) {
      return { ok: false, message: `Filter "${key}" must be a string, number, boolean or null.` };
    }
  }
  return { ok: true, filters: filters as ReportFilters };
}

/** Parses the `filters` query-string JSON without ever throwing. */
export function parseFiltersParam(raw: string | undefined): FilterParseResult {
  if (raw === undefined || raw === "") return { ok: true, filters: undefined };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, message: "Filters must be valid JSON." };
  }
  return validateFilterValues(parsed);
}
