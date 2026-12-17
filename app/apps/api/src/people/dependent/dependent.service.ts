import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { ForbiddenAppError, NotFoundAppError } from "../../platform/errors/errors";
import { EmployeeRepository } from "../employee/employee.repository";
import type { CreateDependentDto } from "./dto/create-dependent.dto";
import { DependentRepository } from "./dependent.repository";

/**
 * "People: Nominee + Dependent/family enrollment" catalog gap closure. Self
 * or admin can manage an employee's dependent/nominee list — same
 * self-or-admin gate as identity-finance.service.ts/personal-detail.service.ts.
 */
@Injectable()
export class DependentService {
  constructor(
    private readonly repository: DependentRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(employeeId: string, dto: CreateDependentDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.create(tenantId, employeeId, {
      fullName: dto.fullName,
      relationship: dto.relationship,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      isDependent: dto.isDependent,
      isNominee: dto.isNominee,
      nomineeSharePercent: dto.nomineeSharePercent,
    });
  }

  async listForEmployee(employeeId: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.findForEmployee(tenantId, employeeId);
  }

  async remove(employeeId: string, id: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    const removed = await this.repository.delete(tenantId, employeeId, id);
    if (removed === 0) {
      throw new NotFoundAppError("OBJ-DEPENDENT", "Dependent not found.");
    }
    return { id };
  }

  private async assertSelfOrAdmin(employeeId: string): Promise<string> {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    const user = await this.authRepository.findUserById(tenantId, userId);
    const isSelf = user?.employeeId === employeeId;
    const isAdmin = !!user?.roles.some((role) => role === "org_admin" || role === "hr_ops");
    if (!isSelf && !isAdmin) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
