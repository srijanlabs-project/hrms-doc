import type { ColumnDef } from "../../../platform/excel/excel-template.types";

/** "All upload" gap closure — LegalEntity Excel template/parser column definitions, kept beside CreateLegalEntityDto. */
export const LEGAL_ENTITY_IMPORT_COLUMNS: ColumnDef[] = [
  {
    key: "code",
    header: "Code",
    required: true,
    example: "SL-01",
    friendlyHint: "short, using only capital letters, numbers, dashes, or underscores (2-20 characters)",
  },
  {
    key: "name",
    header: "Name",
    required: true,
    example: "Srijan Labs Pvt Ltd",
    friendlyHint: "a short descriptive name (2-120 characters)",
  },
  {
    key: "country",
    header: "Country",
    required: false,
    example: "IN",
    friendlyHint: "a 2-letter country code, e.g. IN for India",
  },
  {
    key: "companyId",
    header: "Company ID",
    required: false,
    friendlyHint: "an existing company's internal ID",
    note: "Advanced — leave blank unless you already have this ID.",
  },
];
