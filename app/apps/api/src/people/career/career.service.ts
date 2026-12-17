import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertFileUploadedByCaller } from "../../common/files/file-ownership";
import { RequestContextService } from "../../platform/context/request-context.service";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError } from "../../platform/errors/errors";
import { EmployeeRepository } from "../employee/employee.repository";
import { CareerRepository } from "./career.repository";
import type { CreateContractRenewalDto } from "./dto/create-contract-renewal.dto";
import type { CreateEmployeeDocumentDto } from "./dto/create-employee-document.dto";
import type { CreateMovementDto } from "./dto/create-movement.dto";
import type { CreateProbationDto } from "./dto/create-probation.dto";
import type { DecideProbationDto } from "./dto/decide-probation.dto";
import type { PlaceLegalHoldDto } from "./dto/place-legal-hold.dto";
import type { SetDocumentAccessTierDto } from "./dto/set-document-access-tier.dto";
import type { SignEmployeeDocumentDto } from "./dto/sign-employee-document.dto";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-PEOPLE-003",
    code: "PEOPLE-003",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-PROBATION",
    details: { currentState },
  });
}

/**
 * v1 slice consolidating 3 catalog items — employment information (the
 * effective-dated assignment history deferred back in Phase 2),
 * promotion/demotion/transfer, and deputation/secondment — into one
 * append-only, type-tagged movement ledger that also applies the change
 * directly to the live Employee record. Plus probation/confirmation,
 * contract renewal, and employee documents (docs/.../10, no dedicated spec
 * for contract renewal, 14-employee-documents.md).
 */
@Injectable()
export class CareerService {
  constructor(
    private readonly repository: CareerRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly requestContext: RequestContextService,
    private readonly prisma: PrismaService,
  ) {}

  async getAll(employeeId: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.findAll(tenantId, employeeId);
  }

  /** Admin-only: recording a movement is an HR action, not self-service. */
  async createMovement(employeeId: string, dto: CreateMovementDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, employeeId);

    const history = await this.repository.createAssignmentHistory(tenantId, {
      employeeId,
      changeType: dto.changeType,
      effectiveDate: new Date(dto.effectiveDate),
      fromDepartmentId: employee.departmentId,
      toDepartmentId: dto.toDepartmentId ?? employee.departmentId,
      fromManagerId: employee.managerId,
      toManagerId: dto.toManagerId ?? employee.managerId,
      fromDesignationId: employee.designationId,
      toDesignationId: dto.toDesignationId ?? employee.designationId,
      fromGradeId: employee.gradeId,
      toGradeId: dto.toGradeId ?? employee.gradeId,
      hostEntityName: dto.hostEntityName,
      expectedReturnDate: dto.expectedReturnDate ? new Date(dto.expectedReturnDate) : undefined,
      reason: dto.reason,
      createdByUserId: userId,
    });

    await this.employeeRepository.applyAssignmentChange(tenantId, employeeId, {
      departmentId: dto.toDepartmentId ?? employee.departmentId ?? undefined,
      managerId: dto.toManagerId ?? employee.managerId ?? undefined,
      designationId: dto.toDesignationId ?? employee.designationId ?? undefined,
      gradeId: dto.toGradeId ?? employee.gradeId ?? undefined,
    });

    return history;
  }

  async createProbation(employeeId: string, dto: CreateProbationDto) {
    const { tenantId } = this.requireAuthenticated();
    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    return this.repository.createProbation(tenantId, employeeId, dto);
  }

  async decideProbation(id: string, dto: DecideProbationDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const record = await this.repository.findProbationById(tenantId, id);
    if (!record) {
      throw new NotFoundAppError("OBJ-PROBATION", "Probation record not found.");
    }
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, record.employeeId);
    if (record.status !== "OnProbation" && record.status !== "Extended") {
      throw stateConflict(`This probation record is already ${record.status}.`, record.status);
    }
    const status = dto.decision;
    return this.repository.decideProbation(tenantId, id, {
      status,
      decisionNote: dto.decisionNote,
      extendedUntil: dto.extendedUntil ? new Date(dto.extendedUntil) : undefined,
    });
  }

  async createContractRenewal(employeeId: string, dto: CreateContractRenewalDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, employeeId);
    const renewal = await this.repository.createContractRenewal(
      tenantId,
      employeeId,
      employee.contractEndDate,
      dto,
      userId,
    );
    await this.employeeRepository.updateContractEndDate(tenantId, employeeId, new Date(dto.newEndDate));
    return renewal;
  }

  async addDocument(employeeId: string, dto: CreateEmployeeDocumentDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    if (dto.fileId) {
      await assertFileUploadedByCaller(this.prisma, { tenantId, userId: this.requireAuthenticated().userId, fileId: dto.fileId, field: "fileId" });
    }
    return this.repository.createDocument(tenantId, employeeId, dto);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listPendingDocuments() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findPendingDocuments(tenantId);
  }

  async verifyDocument(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    await this.assertNotOwnDocument(tenantId, userId, document.employeeId);
    return this.repository.updateDocumentStatus(tenantId, id, { status: "Verified", verifiedByUserId: userId });
  }

  /**
   * "Lightweight e-signature acknowledgment" catalog gap closure. The signature is the employee's own act:
   * only the employee the document belongs to may sign it — HR cannot sign on their behalf (there is no
   * "collected offline" status in the schema, so HR is simply blocked). One signature per document.
   */
  async signDocument(id: string, dto: SignEmployeeDocumentDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    const user = await this.authRepository.findUserById(tenantId, userId);
    if (!user?.employeeId || user.employeeId !== document.employeeId) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const existing = await this.repository.findSignature(tenantId, id);
    if (existing) {
      throw new AppError({
        errorRef: "ERR-PEOPLE-004",
        code: "PEOPLE-004",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: "This document has already been signed.",
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-DOCUMENT-SIGNATURE",
        details: { currentState: "Signed" },
      });
    }
    return this.repository.createSignature(tenantId, id, document.employeeId, dto.typedFullName);
  }

  async rejectDocument(id: string, reviewNote?: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    await this.assertNotOwnDocument(tenantId, userId, document.employeeId);
    return this.repository.updateDocumentStatus(tenantId, id, { status: "Rejected", verifiedByUserId: userId, reviewNote });
  }

  /** "Legal hold + granular per-document access tiering" catalog gap closure — org_admin/hr_ops only, see controller's @Roles guard. */
  async setDocumentAccessTier(id: string, dto: SetDocumentAccessTierDto) {
    const { tenantId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    return this.repository.setAccessTier(tenantId, id, dto.accessTier);
  }

  async placeLegalHold(id: string, dto: PlaceLegalHoldDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    const existing = await this.repository.findLegalHold(tenantId, id);
    if (existing && !existing.releasedAt) {
      throw new AppError({
        errorRef: "ERR-PEOPLE-005",
        code: "PEOPLE-005",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: "This document is already under legal hold.",
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-LEGAL-HOLD",
        details: { currentState: "Held" },
      });
    }
    return this.repository.createLegalHold(tenantId, id, dto.reason, userId);
  }

  async releaseLegalHold(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const document = await this.repository.findDocumentById(tenantId, id);
    if (!document) {
      throw new NotFoundAppError("OBJ-EMPLOYEE-DOCUMENT", "Employee document not found.");
    }
    const existing = await this.repository.findLegalHold(tenantId, id);
    if (!existing || existing.releasedAt) {
      throw new NotFoundAppError("OBJ-LEGAL-HOLD", "No active legal hold on this document.");
    }
    return this.repository.releaseLegalHold(tenantId, existing.id);
  }

  /** Segregation of duties: an HR user cannot verify/reject a document that belongs to themself. */
  private async assertNotOwnDocument(tenantId: string, userId: string, documentEmployeeId: string): Promise<void> {
    const user = await this.authRepository.findUserById(tenantId, userId);
    if (user?.employeeId && user.employeeId === documentEmployeeId) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
  }

  /** Actual org_admin/hr_ops gating happens via @Roles on the controller routes that call these methods. */
  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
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
