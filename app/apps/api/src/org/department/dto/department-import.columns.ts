import type { ColumnDef } from "../../../platform/excel/excel-template.types";

/** "All upload" gap closure — Department Excel template/parser column definitions, kept beside CreateDepartmentDto. */
export const DEPARTMENT_IMPORT_COLUMNS: ColumnDef[] = [
  {
    key: "code",
    header: "Code",
    required: true,
    example: "ENG",
    friendlyHint: "short, using only capital letters, numbers, dashes, or underscores (2-20 characters)",
  },
  {
    key: "name",
    header: "Name",
    required: true,
    example: "Engineering",
    friendlyHint: "a short descriptive name (2-120 characters)",
  },
  {
    key: "parentDepartmentId",
    header: "Parent Department ID",
    required: false,
    friendlyHint: "an existing department's internal ID",
    note: "Advanced — leave blank unless you already have this ID.",
  },
  {
    key: "orgUnitId",
    header: "Org Unit ID",
    required: false,
    friendlyHint: "an existing org unit's internal ID",
    note: "Advanced — leave blank unless you already have this ID.",
  },
  {
    key: "financialCenterId",
    header: "Financial Center ID",
    required: false,
    friendlyHint: "an existing financial center's internal ID",
    note: "Advanced — leave blank unless you already have this ID.",
  },
];
