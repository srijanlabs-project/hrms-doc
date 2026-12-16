import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { Prisma } from "@prisma/client";
import { GradeRepository } from "../../org/grade/grade.repository";
import { checkGradeBand } from "../../people/salary-revision/grade-band-check";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { CompensationRepository } from "../../payroll/compensation/compensation.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { CycleRepository } from "../cycle/cycle.repository";
import { ItemRepository } from "./item.repository";
import type { ProposeItemDto } from "./dto/propose-item.dto";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-COMP-ITEM-001",
    code: "COMP-ITEM-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-COMP-ITEM",
    details: { currentState },
  });
}

/**
 * v1 slice of docs/08-submodule-specifications/14-compensation-and-benefits/03-merit-cycles.md:
 * Proposed -> Approved -> Applied only, one item per employee per cycle.
 * Apply writes through to the existing EmployeeCompensation via
 * CompensationRepository — there is no separate publish/payroll-export batch.
 */
@Injectable()
export class ItemService {
  constructor(
    private readonly repository: ItemRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly compensationRepository: CompensationRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly gradeRepository: GradeRepository,
    private readonly requestContext: RequestContextService,
    private readonly authRepository: AuthRepository,
  ) {}

  async propose(cycleId: string, dto: ProposeItemDto) {
    const { tenantId } = this.requireAuthenticated();
    const cycle = await this.cycleRepository.findById(tenantId, cycleId);
    if (!cycle) {
      throw new NotFoundAppError("OBJ-COMP-CYCLE", "Compensation review cycle not found.");
    }
    if (cycle.status !== "Open") {
      throw stateConflict("Proposals can only be added to an Open cycle.", cycle.status);
    }
    const currentComp = await this.compensationRepository.findCurrent(tenantId, dto.employeeId);
    try {
      return await this.repository.create(tenantId, cycleId, dto.employeeId, {
        currentMonthlyBasic: currentComp?.monthlyBasic ?? 0,
        proposedMonthlyBasic: dto.proposedMonthlyBasic,
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
        throw err;
      }
      throw stateConflict("This employee already has a review item in this cycle.", "Duplicate");
    }
  }

  async listForCycle(cycleId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForCycle(tenantId, cycleId);
  }

  async approve(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const item = await this.findOrThrow(tenantId, id);
    // Nobody decides on their own record — not even HR.
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, item.employeeId);
    if (item.status !== "Proposed") {
      throw stateConflict("Only a Proposed item can be approved.", item.status);
    }
    return this.repository.approve(tenantId, id);
  }

  async apply(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const item = await this.findOrThrow(tenantId, id);
    if (item.status !== "Approved") {
      throw stateConflict("Only an Approved item can be applied.", item.status);
    }
    await this.compensationRepository.revise(tenantId, item.employeeId, {
      monthlyBasic: item.proposedMonthlyBasic,
      effectiveFrom: new Date(),
    });
    const applied = await this.repository.apply(tenantId, id);

    const employee = await this.employeeRepository.findById(tenantId, item.employeeId);
    const grade = employee?.gradeId ? await this.gradeRepository.findById(tenantId, employee.gradeId) : null;
    const gradeBandCheck = checkGradeBand(item.proposedMonthlyBasic, grade);
    return { ...applied, gradeBandCheck };
  }

  private async findOrThrow(tenantId: string, id: string) {
    const item = await this.repository.findById(tenantId, id);
    if (!item) {
      throw new NotFoundAppError("OBJ-COMP-ITEM", "Compensation review item not found.");
    }
    return item;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
