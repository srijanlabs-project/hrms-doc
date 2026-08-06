import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BulkPreviewTable, type BulkPreviewRow } from "../../components/BulkPreviewTable";
import { ExcelUploadField } from "../../components/ExcelUploadField";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import {
  IMPORTABLE_ENTITY_TYPES,
  importTemplateUrl,
  runImportBatchUpload,
} from "../../lib/api/implementation";
import type { ImportableEntityType, ImportRowResult, RunImportBatchResult } from "../../lib/api/implementation";

function toPreviewRows(results: ImportRowResult[]): BulkPreviewRow[] {
  return results.map((r) => ({
    rowNumber: r.index + 2, // +1 for 0-based index, +1 for the header row
    label: r.label,
    status: r.success ? "Pass" : "Error",
    messages: r.success ? [] : r.errors?.map((e) => `${e.field}: ${e.message}`) ?? [r.error ?? "This row has a problem."],
  }));
}

/**
 * "All upload across application" gap closure — a real .xlsx template
 * download + upload, replacing JSON-paste. Preview (dry run) always runs
 * first, showing a plain-language pass/error report per row before Import
 * commits anything.
 */
export function DataImportPanel({ onCommitted }: { onCommitted: () => void }) {
  const queryClient = useQueryClient();
  const [entityType, setEntityType] = useState<ImportableEntityType>("Employee");
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<BulkPreviewRow[] | null>(null);
  const [committed, setCommitted] = useState(false);

  const runMutation = useMutation({
    mutationFn: ({ dryRun }: { dryRun: boolean }) => {
      if (!file) throw new Error("Choose a .xlsx file first.");
      return runImportBatchUpload(entityType, file, dryRun);
    },
    onSuccess: (result: RunImportBatchResult) => {
      if (result.dryRun) {
        setPreviewRows(toPreviewRows(result.results));
        setCommitted(false);
      } else {
        setPreviewRows(
          toPreviewRows(
            result.batch.rows?.map((r) => ({ index: r.rowIndex, success: r.success, error: r.errorMessage ?? undefined })) ?? [],
          ),
        );
        setCommitted(true);
        void queryClient.invalidateQueries({ queryKey: ["import-batches"] });
        onCommitted();
      }
    },
  });
  const runError = runMutation.error instanceof ApiError ? runMutation.error.message : runMutation.error instanceof Error ? runMutation.error.message : undefined;
  const cleanPreview = previewRows !== null && !committed && previewRows.every((r) => r.status === "Pass") && previewRows.length > 0;

  return (
    <Card title="Data Import">
      <p className="mb-3 text-sm text-ink-muted">
        Download the template for the module you want to import, fill it in, then upload it here. Preview checks every row
        before anything is created.
      </p>
      <div className="mb-3">
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value as ImportableEntityType);
            setFile(null);
            setPreviewRows(null);
          }}
          className="input w-40"
        >
          {IMPORTABLE_ENTITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>
      <ExcelUploadField
        templateUrl={importTemplateUrl(entityType)}
        selectedFileName={file?.name}
        onFileSelected={(f) => {
          setFile(f);
          setPreviewRows(null);
          setCommitted(false);
        }}
      />
      {runError && <p className="mt-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{runError}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => runMutation.mutate({ dryRun: true })}
          disabled={runMutation.isPending || !file}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-muted disabled:opacity-60"
        >
          Preview
        </button>
        <button
          type="button"
          onClick={() => runMutation.mutate({ dryRun: false })}
          disabled={runMutation.isPending || !cleanPreview}
          title={cleanPreview ? undefined : "Run a clean Preview first"}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          Import
        </button>
      </div>
      {previewRows && <BulkPreviewTable rows={previewRows} />}
      {committed && <p className="mt-2 text-xs text-positive">Import committed.</p>}
    </Card>
  );
}
