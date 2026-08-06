/**
 * "All upload across application should have a downloadable xlsx template
 * and xlsx upload" gap closure. Shared column/sheet definition types used by
 * every bulk-import feature (Generic Import, Company Setup, Employee Bulk
 * Import) to generate a template and parse an uploaded file back into rows.
 */
export interface ColumnDef {
  /** Row property name downstream DTO validation expects. */
  key: string;
  /** Human label shown as the column header. */
  header: string;
  /** Drives bold + amber-fill header styling and a trailing "*" in the label. */
  required: boolean;
  /** Populates the template's example row when no explicit exampleRows are given. */
  example?: string | number;
  /** When present, adds an Excel dropdown (data validation) to the column. */
  enumValues?: readonly string[];
  /** Short hint shown as a header-cell comment (hover tooltip). */
  note?: string;
  /**
   * Plain-language description of what this field expects — reused both in
   * the template's column note and as the basis of any validation-failure
   * message for this field. Deliberately not optional: every column needs a
   * non-technical description a real user can act on.
   */
  friendlyHint: string;
  /** Triggers Date-object normalization when parsing an uploaded file. */
  isDate?: boolean;
}

export interface TemplateSheetDef {
  /** Also the key parseWorkbook() rows are returned under for multi-sheet templates. */
  sheetName: string;
  columns: ColumnDef[];
  /** 1-2 sample rows; falls back to a single row built from each column's `example` when omitted. */
  exampleRows?: Record<string, string | number>[];
}

export interface PreviewRowResult {
  rowNumber: number;
  status: "Pass" | "Error";
  errors: { field: string; message: string }[];
}
