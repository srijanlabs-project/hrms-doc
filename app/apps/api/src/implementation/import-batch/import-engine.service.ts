import { Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { Prisma } from "@prisma/client";
import { DepartmentService } from "../../org/department/department.service";
import { CreateDepartmentDto } from "../../org/department/dto/create-department.dto";
import { LegalEntityService } from "../../org/legal-entity/legal-entity.service";
import { CreateLegalEntityDto } from "../../org/legal-entity/dto/create-legal-entity.dto";
import { LeavePolicyService } from "../../leave/policy/leave-policy.service";
import { CreateLeavePolicyDto } from "../../leave/policy/dto/create-leave-policy.dto";
import { EmployeeCodeResolverService } from "../../people/employee/employee-code-resolver.service";
import { EmployeeService } from "../../people/employee/employee.service";
import { CreateEmployeeDto } from "../../people/employee/dto/create-employee.dto";
import { EMPLOYEE_IMPORT_COLUMNS } from "../../people/employee/dto/employee-import.columns";
import { DEPARTMENT_IMPORT_COLUMNS } from "../../org/department/dto/department-import.columns";
import { LEGAL_ENTITY_IMPORT_COLUMNS } from "../../org/legal-entity/dto/legal-entity-import.columns";
import { LEAVE_POLICY_IMPORT_COLUMNS } from "../../leave/policy/dto/leave-policy-import.columns";
import type { ColumnDef } from "../../platform/excel/excel-template.types";
import { translateValidationErrors } from "../../platform/excel/friendly-validation";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { NotFoundAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { ImportBatchRepository } from "./import-batch.repository";

/**
 * A generic multi-entity import engine (E31 Implementation and Migration):
 * one configurable surface for legacy-system data migration across modules,
 * reusing each module's existing create(dto) service rather than a parallel
 * per-entity bulk path — the same row-validate-partial-success pattern
 * EmployeeService.bulkCreate already established, generalized.
 */
export const IMPORTABLE_ENTITY_TYPES = ["Employee", "Department", "LegalEntity", "LeavePolicy"] as const;
export type ImportableEntityType = (typeof IMPORTABLE_ENTITY_TYPES)[number];

export interface ImportRowResult {
  index: number;
  success: boolean;
  error?: string;
  /** "Preview should show pass/error with plain-language errors" gap closure — structured, per-field messages. */
  errors?: { field: string; message: string }[];
  label?: string;
  createdEntityId?: string;
}

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-IMPORT-BATCH-001",
    code: "IMPORT-BATCH-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-IMPORT-BATCH",
  });
}

interface EntityDefinition {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dtoClass: new () => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  create: (dto: any) => Promise<{ id: string; label: string }>;
  columns: ColumnDef[];
}

@Injectable()
export class ImportEngineService {
  constructor(
    private readonly employeeService: EmployeeService,
    private readonly departmentService: DepartmentService,
    private readonly legalEntityService: LegalEntityService,
    private readonly leavePolicyService: LeavePolicyService,
    private readonly codeResolver: EmployeeCodeResolverService,
    private readonly repository: ImportBatchRepository,
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  private get tenantId(): string {
    return this.requestContext.tenantId!;
  }

  /** "All upload" gap closure — exposes the column definitions for template generation/upload parsing. HTTP-layer plumbing, not business logic. */
  getColumns(entityType: ImportableEntityType): ColumnDef[] {
    return this.getDefinition(entityType).columns;
  }

  private getDefinition(entityType: ImportableEntityType): EntityDefinition {
    switch (entityType) {
      case "Employee":
        return {
          dtoClass: CreateEmployeeDto,
          columns: EMPLOYEE_IMPORT_COLUMNS,
          create: async (dto: CreateEmployeeDto) => {
            const created = await this.employeeService.create(dto);
            return { id: created.id, label: created.employeeCode };
          },
        };
      case "Department":
        return {
          dtoClass: CreateDepartmentDto,
          columns: DEPARTMENT_IMPORT_COLUMNS,
          create: async (dto: CreateDepartmentDto) => {
            const created = await this.departmentService.create(dto);
            return { id: created.id, label: created.code };
          },
        };
      case "LegalEntity":
        return {
          dtoClass: CreateLegalEntityDto,
          columns: LEGAL_ENTITY_IMPORT_COLUMNS,
          create: async (dto: CreateLegalEntityDto) => {
            const created = await this.legalEntityService.create(dto);
            return { id: created.id, label: created.code };
          },
        };
      case "LeavePolicy":
        return {
          dtoClass: CreateLeavePolicyDto,
          columns: LEAVE_POLICY_IMPORT_COLUMNS,
          create: async (dto: CreateLeavePolicyDto) => {
            const created = await this.leavePolicyService.create(dto);
            return { id: created.id, label: created.name };
          },
        };
    }
  }

  async processRows(entityType: ImportableEntityType, rows: Record<string, unknown>[], dryRun: boolean) {
    const definition = this.getDefinition(entityType);

    // "All upload" gap closure — Employee rows carry spreadsheet-friendly
    // departmentCode/managerEmployeeCode; resolve them to UUIDs up front,
    // same as EmployeeService.bulkCreate. Other entity types are unaffected.
    let workingRows = rows;
    const codeErrors = new Map<number, string>();
    if (entityType === "Employee") {
      const resolution = await this.codeResolver.resolveRows(this.tenantId, rows);
      workingRows = resolution.resolved;
      resolution.rowErrors.forEach((message, index) => codeErrors.set(index, message));
    }

    const results: ImportRowResult[] = [];
    for (let index = 0; index < workingRows.length; index++) {
      const codeError = codeErrors.get(index);
      if (codeError) {
        results.push({ index, success: false, error: codeError, errors: [{ field: "Department/Manager Code", message: codeError }] });
        continue;
      }

      const dto = plainToInstance(definition.dtoClass, workingRows[index]);
      const validationErrors = await validate(dto);
      if (validationErrors.length > 0) {
        const friendlyErrors = translateValidationErrors(validationErrors, definition.columns);
        const message = friendlyErrors.map((e) => e.message).join(" ");
        results.push({ index, success: false, error: message, errors: friendlyErrors });
        continue;
      }
      if (dryRun) {
        results.push({ index, success: true });
        continue;
      }
      try {
        const created = await definition.create(dto);
        results.push({ index, success: true, label: created.label, createdEntityId: created.id });
      } catch (err) {
        const message = err instanceof AppError ? err.message : "Unknown error";
        results.push({ index, success: false, error: message, errors: [{ field: "Row", message }] });
      }
    }

    if (dryRun) {
      return { dryRun: true as const, results };
    }

    const successCount = results.filter((r) => r.success).length;
    const batch = await this.repository.createBatch(this.tenantId, {
      entityType,
      totalRows: rows.length,
      successCount,
      failureCount: rows.length - successCount,
      triggeredByUserId: this.requestContext.userId!,
      rows: results,
    });
    return { dryRun: false as const, batch };
  }

  listBatches() {
    return this.repository.findAll(this.tenantId);
  }

  async getBatch(id: string) {
    const batch = await this.repository.findById(this.tenantId, id);
    if (!batch) {
      throw new NotFoundAppError("OBJ-IMPORT-BATCH", "Import batch not found.");
    }
    return batch;
  }

  /** Undoes a committed batch by soft-deleting the rows it created — not a hard delete, so it's itself reversible at the data layer if needed. */
  async rollback(id: string) {
    const batch = await this.getBatch(id);
    if (batch.status === "RolledBack") {
      throw stateConflict("This batch has already been rolled back.");
    }

    await this.prisma.withTenant(this.tenantId, async (tx) => {
      for (const row of batch.rows) {
        if (row.success && row.createdEntityId) {
          await this.softDeleteEntity(tx, batch.entityType as ImportableEntityType, row.createdEntityId);
        }
      }
    });

    return this.repository.markRolledBack(this.tenantId, id);
  }

  private async softDeleteEntity(tx: Prisma.TransactionClient, entityType: ImportableEntityType, id: string): Promise<void> {
    const data = { deletedAt: new Date() };
    switch (entityType) {
      case "Employee":
        await tx.employee.update({ where: { id }, data });
        break;
      case "Department":
        await tx.department.update({ where: { id }, data });
        break;
      case "LegalEntity":
        await tx.legalEntity.update({ where: { id }, data });
        break;
      case "LeavePolicy":
        await tx.leavePolicy.update({ where: { id }, data });
        break;
    }
  }
}
