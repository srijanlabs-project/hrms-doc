import { Injectable } from "@nestjs/common";
import { round2 } from "../../payroll/calc/payroll-calculator";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateContractorPaymentDto } from "./dto/create-contractor-payment.dto";
import { ContractorPaymentRepository } from "./contractor-payment.repository";

/** "TDS on contractor payments (194J/194C)" catalog gap closure. Flat rate per section — see schema.prisma's ContractorPayment comment. */
const TDS_RATES: Record<string, number> = { "194J": 10, "194C": 2 };

@Injectable()
export class ContractorPaymentService {
  constructor(
    private readonly repository: ContractorPaymentRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateContractorPaymentDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const tdsRate = TDS_RATES[dto.tdsSection];
    const tdsAmount = round2(dto.invoiceAmount * (tdsRate / 100));
    const netPayable = round2(dto.invoiceAmount - tdsAmount);
    return this.repository.create(tenantId, {
      externalWorkerId: dto.externalWorkerId,
      invoiceAmount: dto.invoiceAmount,
      tdsSection: dto.tdsSection,
      tdsRate,
      tdsAmount,
      netPayable,
      paymentDate: new Date(dto.paymentDate),
      createdByUserId: userId,
    });
  }

  async listForWorker(externalWorkerId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForWorker(tenantId, externalWorkerId);
  }

  async listAll() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async markPaid(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const payment = await this.repository.findById(tenantId, id);
    if (!payment) {
      throw new NotFoundAppError("OBJ-CONTRACTOR-PAYMENT", "Contractor payment not found.");
    }
    const count = await this.repository.markPaid(tenantId, id);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-CONTRACTOR-PAYMENT", "This payment has already been marked paid.");
    }
    return this.repository.findById(tenantId, id);
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
