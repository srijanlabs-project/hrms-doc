import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listRequisitions } from "../../lib/api/recruitment";
import { useAuth } from "../auth/AuthProvider";
import { PipelinePanel } from "./PipelinePanel";
import { QuestionBankPanel } from "./QuestionBankPanel";
import { RequisitionsPanel } from "./RequisitionsPanel";

const RECRUITMENT_ADMIN_ROLES = ["org_admin", "hr_ops"];

/**
 * Recruitment & ATS, Phase 6 — docs/03-module-specifications/06-recruitment-ats.md.
 * No candidate-facing portal or recruiter/hiring-manager permission split in
 * v1 — the whole surface is org_admin/hr_ops, same authorization model as
 * PayrollWorkspacePage. Backend already 403s everyone else; this gate just
 * avoids firing those calls and shows a clearer message instead.
 */
export function RecruitmentPage() {
  const { user } = useAuth();
  const [selectedRequisitionId, setSelectedRequisitionId] = useState<string | null>(null);
  const isAdmin = RECRUITMENT_ADMIN_ROLES.some((role) => user?.roles.includes(role));
  const requisitions = useQuery({ queryKey: ["requisitions"], queryFn: listRequisitions, enabled: isAdmin });
  const selectedRequisition = requisitions.data?.find((r) => r.id === selectedRequisitionId) ?? null;

  if (!isAdmin) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        Recruitment administration is restricted to HR Operations and Org Admin roles.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Recruitment</h1>
        <p className="text-ink-muted">Manage requisitions, candidate pipelines, and offers.</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <RequisitionsPanel selectedId={selectedRequisitionId} onSelect={setSelectedRequisitionId} />
        {selectedRequisitionId ? (
          <div className="space-y-4">
            <PipelinePanel requisitionId={selectedRequisitionId} />
            {selectedRequisition && <QuestionBankPanel requisition={selectedRequisition} />}
          </div>
        ) : (
          <div className="flex items-center justify-center rounded-(--radius-card) border border-dashed border-border p-8 text-ink-muted">
            Select a requisition to see its candidate pipeline.
          </div>
        )}
      </div>
    </div>
  );
}
