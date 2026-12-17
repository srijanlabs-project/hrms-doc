import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import type { CreateContractorContractDto } from "./dto/create-contractor-contract.dto";
import type { UpdateContractorContractDto } from "./dto/update-contractor-contract.dto";
import { ContractorContractRepository, type ContractWithRefs } from "./contractor-contract.repository";
import { contractStatus, dateRangeError, daysBetween, utcToday } from "./contract-status";
import { WorkerRepository } from "./worker.repository";

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-CONTRACTOR-CONTRACT-001",
    code: "CONTRACTOR-CONTRACT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-CONTRACTOR-CONTRACT",
  });
}

/**
 * "Contractor: contract document + expiry tracking" catalog gap closure,
 * deepened â€” ExternalWorker.contractStartDate/contractEndDate remain the
 * single source of truth for "the current contract" (still what
 * ExpiryReminderService.checkContractorContractExpiry() reads, untouched);
 * this adds a real append-only renewal history alongside it. Recording a new
 * ContractorContract row keeps ExternalWorker's own dates in sync as a
 * side-effect, so nothing downstream needs to change to see "current."
 */
@Injectable()
export class ContractorContractService {
  constructor(
    private readonly repository: ContractorContractRepository,
    private readonly workerRepository: WorkerRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateContractorContractDto) {
    const { tenantId } = this.requireAuthenticated();

    const worker = await this.workerRepository.findById(tenantId, dto.externalWorkerId);
    if (!worker) {
      throw new NotFoundAppError("OBJ-EXTERNAL-WORKER", "External worker not found.");
    }
    const rangeError = dateRangeError(new Date(dto.startDate), new Date(dto.endDate));
    if (rangeError) throw new ValidationAppError([rangeError]);

    const previous = await this.repository.findLatestForWorker(tenantId, dto.externalWorkerId);

    const contract = await this.repository.create(tenantId, {
      externalWorkerId: dto.externalWorkerId,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
      renewalNumber: previous ? previous.renewalNumber + 1 : 0,
      previousContractId: previous?.id,
    });

    await this.workerRepository.transition(tenantId, dto.externalWorkerId, ["Draft", "PendingApproval", "Active", "Expired", "Suspended", "Inactive"], {
      contractStartDate: contract.startDate,
      contractEndDate: contract.endDate,
    });

    return contract;
  }

  async listForWorker(externalWorkerId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForWorker(tenantId, externalWorkerId);
  }

  /** Contracts across the tenant (or one worker), each with its derived status and days to the end date. */
  async listAll(externalWorkerId?: string) {
    const { tenantId } = this.requireAuthenticated();
    const today = utcToday();
    const rows = await this.repository.findAll(tenantId, externalWorkerId);
    return rows.map((row) => this.toView(row, today));
  }

  /** Only a worker's current (latest) contract can be edited — older ones are renewal history. Keeps the worker's own dates in sync. */
  async update(id: string, dto: UpdateContractorContractDto) {
    const { tenantId } = this.requireAuthenticated();
    if (dto.startDate === undefined && dto.endDate === undefined) {
      throw new ValidationAppError([{ field: "endDate", code: "NOTHING_TO_UPDATE", message: "Provide a start date or an end date to change." }]);
    }
    const contract = await this.getCurrentOrThrow(tenantId, id, "edited");
    const startDate = dto.startDate ? new Date(dto.startDate) : contract.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : contract.endDate;
    const rangeError = dateRangeError(startDate, endDate);
    if (rangeError) throw new ValidationAppError([rangeError]);

    await this.repository.update(tenantId, id, { startDate, endDate });
    await this.syncWorkerDates(tenantId, contract.externalWorkerId, startDate, endDate);
    return this.getView(tenantId, id);
  }

  /**
   * Ends the current contract now. There is no stored "terminated" flag, so termination moves the end date
   * to yesterday (the contract then reads Expired) and the worker's own end date follows; the nightly expiry
   * sweep (or Ops "run now") then marks the worker Expired and revokes access. A contract that has not run
   * for at least a day cannot be terminated — change its dates instead.
   */
  async terminate(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const contract = await this.getCurrentOrThrow(tenantId, id, "terminated");
    const today = utcToday();
    const status = contractStatus(contract, false, today);
    if (status === "Expired") {
      throw stateConflict("This contract has already ended.");
    }
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    if (status === "Upcoming" || contract.startDate.getTime() > yesterday.getTime()) {
      throw stateConflict("This contract has not been running for a full day yet — edit its dates instead of terminating it.");
    }
    await this.repository.update(tenantId, id, { endDate: yesterday });
    await this.syncWorkerDates(tenantId, contract.externalWorkerId, contract.startDate, yesterday);
    return this.getView(tenantId, id);
  }

  private async getView(tenantId: string, id: string) {
    const row = await this.repository.findByIdWithRefs(tenantId, id);
    if (!row) throw new NotFoundAppError("OBJ-CONTRACTOR-CONTRACT", "Contract not found.");
    return this.toView(row, utcToday());
  }

  private async getCurrentOrThrow(tenantId: string, id: string, verb: string): Promise<ContractWithRefs> {
    const contract = await this.repository.findByIdWithRefs(tenantId, id);
    if (!contract) {
      throw new NotFoundAppError("OBJ-CONTRACTOR-CONTRACT", "Contract not found.");
    }
    if (contract.renewedBy) {
      throw stateConflict(`This contract was replaced by a later renewal and can no longer be ${verb}.`);
    }
    return contract;
  }

  private async syncWorkerDates(tenantId: string, externalWorkerId: string, startDate: Date, endDate: Date) {
    await this.workerRepository.transition(tenantId, externalWorkerId, ["Draft", "PendingApproval", "Active", "Expired", "Suspended", "Inactive"], {
      contractStartDate: startDate,
      contractEndDate: endDate,
    });
  }

  private toView(row: ContractWithRefs, today: Date) {
    const superseded = row.renewedBy !== null;
    return {
      id: row.id,
      externalWorkerId: row.externalWorkerId,
      worker: {
        id: row.externalWorker.id,
        fullName: row.externalWorker.fullName,
        status: row.externalWorker.status,
        category: row.externalWorker.category,
        vendorName: row.externalWorker.vendor.name,
      },
      startDate: row.startDate,
      endDate: row.endDate,
      renewalNumber: row.renewalNumber,
      isCurrent: !superseded,
      status: contractStatus(row, superseded, today),
      daysToEnd: superseded ? null : daysBetween(today, row.endDate),
      createdAt: row.createdAt,
    };
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
