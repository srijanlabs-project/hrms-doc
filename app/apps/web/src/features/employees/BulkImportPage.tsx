import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { BulkPreviewTable, type BulkPreviewRow } from "../../components/BulkPreviewTable";
import { ExcelUploadField } from "../../components/ExcelUploadField";
import { useAuth } from "../auth/AuthProvider";
import { bulkImportEmployeesUpload, employeeBulkImportTemplateUrl } from "../../lib/api/employees";
import type { BulkImportRowResult } from "../../lib/api/types";

const IMPORT_ADMIN_ROLES = ["org_admin", "hr_ops"];

function toPreviewRows(results: BulkImportRowResult[]): BulkPreviewRow[] {
  return results.map((r) => ({
    rowNumber: r.index + 2, // +1 for 0-based index, +1 for the header row
    label: r.employeeCode,
    status: r.success ? "Pass" : "Error",
    messages: r.success ? [] : r.errors?.map((e) => `${e.field}: ${e.message}`) ?? [r.error ?? "This row has a problem."],
  }));
}

/**
 * "All upload across application" gap closure — a real .xlsx template
 * download + upload, replacing CSV-paste, with a Preview (dry run) step
 * before anything is created.
 */
export function BulkImportPage() {
  const { user } = useAuth();
  const isAdmin = IMPORT_ADMIN_ROLES.some((role) => user?.roles.includes(role));
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<BulkPreviewRow[] | null>(null);
  const [committed, setCommitted] = useState(false);

  const runMutation = useMutation({
    mutationFn: (dryRun: boolean) => {
      if (!file) throw new Error("Choose a .xlsx file first.");
      return bulkImportEmployeesUpload(file, dryRun);
    },
    onSuccess: (results, dryRun) => {
      setPreviewRows(toPreviewRows(results));
      setCommitted(!dryRun);
    },
  });

  const cleanPreview = previewRows !== null && !committed && previewRows.every((r) => r.status === "Pass") && previewRows.length > 0;

  if (!isAdmin) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        Bulk import is restricted to HR Operations and Org Admin roles.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Bulk Import Employees</h1>
        <p className="text-ink-muted">Download the template, fill it in, then upload it to create multiple employee records at once.</p>
      </header>

      <Card title="1. Upload">
        <ExcelUploadField
          templateUrl={employeeBulkImportTemplateUrl()}
          selectedFileName={file?.name}
          onFileSelected={(f) => {
            setFile(f);
            setPreviewRows(null);
            setCommitted(false);
          }}
        />
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => runMutation.mutate(true)}
            disabled={runMutation.isPending || !file}
            className="rounded-lg border border-border px-4 py-2 font-medium hover:border-primary disabled:opacity-60"
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => runMutation.mutate(false)}
            disabled={runMutation.isPending || !cleanPreview}
            title={cleanPreview ? undefined : "Run a clean Preview first"}
            className="rounded-lg bg-primary px-4 py-2 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {runMutation.isPending ? "Working…" : "Import All"}
          </button>
        </div>
        {runMutation.error instanceof Error && (
          <p className="mt-2 rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{runMutation.error.message}</p>
        )}
      </Card>

      {previewRows && (
        <Card title={committed ? "2. Results" : "2. Preview"}>
          <BulkPreviewTable rows={previewRows} />
          {committed && <p className="mt-2 text-xs text-positive">Import committed.</p>}
        </Card>
      )}
    </div>
  );
}
