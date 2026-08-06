import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BulkPreviewTable, type BulkPreviewRow } from "../../components/BulkPreviewTable";
import { ExcelUploadField } from "../../components/ExcelUploadField";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { runSetupStepUpload, setupStepTemplateUrl, type SetupStepKey, type StepResult } from "../../lib/api/company-setup";

function toPreviewRows(result: StepResult): BulkPreviewRow[] {
  return result.results.map((r, i) => ({
    rowNumber: i + 2,
    label: `${r.entity} ${r.code}`,
    status: r.success ? "Pass" : "Error",
    messages: r.success ? [] : [r.error ?? "This row has a problem."],
  }));
}

/**
 * "All upload across application" gap closure — a real .xlsx template
 * download + upload, replacing JSON-paste. Preview always runs first.
 */
export function CompanySetupStep({
  stepNumber,
  stepKey,
  title,
  description,
  progress,
  locked,
  lockedReason,
}: {
  stepNumber: number;
  stepKey: SetupStepKey;
  title: string;
  description: string;
  progress: string;
  locked: boolean;
  lockedReason?: string;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<BulkPreviewRow[] | null>(null);
  const [rawResult, setRawResult] = useState<StepResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: (dryRun: boolean) => {
      if (!file) throw new Error("Choose a .xlsx file first.");
      return runSetupStepUpload(stepKey, file, dryRun);
    },
    onSuccess: (result) => {
      setRunError(null);
      setRawResult(result);
      setPreviewRows(toPreviewRows(result));
      if (!result.dryRun) queryClient.invalidateQueries({ queryKey: ["company-setup-status"] });
    },
    onError: (err) => setRunError(err instanceof ApiError ? err.payload.message : err instanceof Error ? err.message : "Something went wrong."),
  });

  const cleanPreview = rawResult?.dryRun === true && rawResult.failed === 0 && rawResult.total > 0;

  return (
    <Card title={`Step ${stepNumber} — ${title}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[60ch] text-xs text-ink-faint">{description}</p>
        <Badge tone={locked ? "neutral" : "info"}>{progress}</Badge>
      </div>

      {locked ? (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-ink-muted">{lockedReason}</p>
      ) : (
        <>
          <ExcelUploadField
            templateUrl={setupStepTemplateUrl(stepKey)}
            selectedFileName={file?.name}
            onFileSelected={(f) => {
              setFile(f);
              setPreviewRows(null);
              setRawResult(null);
              setRunError(null);
            }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => run.mutate(true)}
              disabled={run.isPending || !file}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover disabled:opacity-60"
            >
              {run.isPending ? "Working…" : "Preview"}
            </button>
            <button
              type="button"
              onClick={() => run.mutate(false)}
              disabled={run.isPending || !cleanPreview}
              title={cleanPreview ? undefined : "Run a clean Preview first"}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              Commit
            </button>
          </div>

          {runError && <p className="mt-2 rounded-lg bg-negative-soft px-3 py-2 text-xs text-negative">{runError}</p>}

          {previewRows && <BulkPreviewTable rows={previewRows} />}
          {rawResult && !rawResult.dryRun && rawResult.failed === 0 && (
            <p className="mt-2 text-xs text-positive">Committed.</p>
          )}
        </>
      )}
    </Card>
  );
}
