import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateContractorContractDto } from "./dto/create-contractor-contract.dto";
import { ContractorContractRepository } from "./contractor-contract.repository";
import { WorkerRepository } from "./worker.repository";

/**
 * "Contractor: contract document + expiry tracking" catalog gap closure,
 * deepened — ExternalWorker.contractStartDate/contractEndDate remain the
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

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
