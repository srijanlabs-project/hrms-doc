import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { ReimbursementBatchRepository } from "./reimbursement-batch.repository";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-REIMBURSEMENT-BATCH-001",
    code: "REIMBURSEMENT-BATCH-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-REIMBURSEMENT-BATCH",
    details: { currentState },
  });
}

/**
 * "Payroll-integrated reimbursement payout batching" catalog gap closure —
 * a real settlement-run model, mirroring PayrollRun's Draft->Processed->
 * Approved lifecycle at a smaller scale, replacing ExpenseClaim's plain
 * "mark as paid" toggle for claims assigned to a batch. No live
 * disbursement channel — that's a follow-up, not part of this slice.
 */
@Injectable()
export class ReimbursementBatchService {
  constructor(
    private readonly repository: ReimbursementBatchRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(periodLabel: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, periodLabel);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async addClaims(batchId: string, claimIds: string[]) {
    const { tenantId } = this.requireAuthenticated();
    const batch = await this.findOrThrow(tenantId, batchId);
    if (batch.status !== "Draft") {
      throw stateConflict("Claims can only be added to a Draft batch.", batch.status);
    }
    const attached = await this.repository.addEligibleClaims(tenantId, batchId, claimIds);
    return { attached, batch: await this.findOrThrow(tenantId, batchId) };
  }

  async process(batchId: string) {
    const { tenantId } = this.requireAuthenticated();
    const batch = await this.findOrThrow(tenantId, batchId);
    if (batch.status !== "Draft") {
      throw stateConflict("Only a Draft batch can be processed.", batch.status);
    }
    return this.repository.markProcessed(tenantId, batchId);
  }

  async pay(batchId: string) {
    const { tenantId } = this.requireAuthenticated();
    const batch = await this.findOrThrow(tenantId, batchId);
    if (batch.status !== "Processed") {
      throw stateConflict("Only a Processed batch can be marked Paid.", batch.status);
    }
    return this.repository.markPaid(tenantId, batchId);
  }

  private async findOrThrow(tenantId: string, id: string) {
    const batch = await this.repository.findById(tenantId, id);
    if (!batch) {
      throw new NotFoundAppError("OBJ-REIMBURSEMENT-BATCH", "Reimbursement batch not found.");
    }
    return batch;
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
