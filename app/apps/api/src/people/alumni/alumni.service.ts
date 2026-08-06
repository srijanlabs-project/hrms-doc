import { Injectable } from "@nestjs/common";
import type { EmployeeWithDepartment } from "../employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { TenantBoundaryError } from "../../platform/errors/errors";
import { AlumniRepository } from "./alumni.repository";

/**
 * "Alumni" catalog gap closure — a real directory populated at Exit time
 * from the existing Employee.alumniOptIn/alumniContactEmail fields, which
 * had no read or write path anywhere in the codebase before this.
 */
@Injectable()
export class AlumniService {
  constructor(
    private readonly repository: AlumniRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async createFromSeparation(tenantId: string, employee: EmployeeWithDepartment, exitDate: Date): Promise<void> {
    if (!employee.alumniOptIn) {
      return;
    }
    const lastDesignationTitle = employee.designationId
      ? await this.repository.findDesignationTitle(tenantId, employee.designationId)
      : null;
    await this.repository.create(tenantId, {
      employeeId: employee.id,
      lastDesignationTitle: lastDesignationTitle ?? "Not specified",
      lastDepartmentName: employee.department?.name ?? null,
      exitDate,
      contactEmail: employee.alumniContactEmail ?? employee.personalEmail ?? "",
    });
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
