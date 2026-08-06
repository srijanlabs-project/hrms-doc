import { Badge } from "./ui/Badge";

export interface BulkPreviewRow {
  /** 1-based, shown to the user (row 1 in the spreadsheet is the header, so data starts at row 2). */
  rowNumber: number;
  /** A short label identifying the row (e.g. an employee code), when available. */
  label?: string;
  status: "Pass" | "Error";
  /** Plain-language messages only — never raw validator output. */
  messages: string[];
}

/**
 * "Preview should show pass/error with plain-language error definitions, not
 * technical" gap closure — shared across every bulk-import panel so Preview
 * looks and reads the same everywhere.
 */
export function BulkPreviewTable({ rows }: { rows: BulkPreviewRow[] }) {
  const passCount = rows.filter((r) => r.status === "Pass").length;
  const errorRows = rows.filter((r) => r.status === "Error");

  return (
    <div className="mt-3 border-t border-border pt-3">
      <p className="text-sm">
        <Badge tone={errorRows.length === 0 ? "positive" : "warning"}>
          {passCount} of {rows.length} row(s) look good
        </Badge>
        {errorRows.length > 0 && <span className="ml-2 text-ink-muted">{errorRows.length} need fixing</span>}
      </p>
      {errorRows.length > 0 && (
        <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
          {errorRows.map((row) => (
            <li key={row.rowNumber} className="rounded-lg border border-negative-soft bg-negative-soft/40 p-2 text-xs">
              <div className="mb-1 flex items-center gap-2">
                <Badge tone="negative">Error</Badge>
                <span className="font-semibold">
                  Row {row.rowNumber}
                  {row.label ? ` (${row.label})` : ""}
                </span>
              </div>
              <ul className="list-inside list-disc space-y-0.5 text-negative">
                {row.messages.map((message, i) => (
                  <li key={i}>{message}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
