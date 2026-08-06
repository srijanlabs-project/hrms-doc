import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { violatesSegregationOfDuties } from "../../platform/security/segregation-of-duties";
import { EmployeeRepository } from "../employee/employee.repository";
import type { CreateBankAccountChangeRequestDto } from "./dto/create-bank-account-change-request.dto";
import type { CreateBankAccountDto } from "./dto/create-bank-account.dto";
import type { CreateIdentityDocumentChangeRequestDto } from "./dto/create-identity-document-change-request.dto";
import type { CreateIdentityDocumentDto } from "./dto/create-identity-document.dto";
import type { DecideBankAccountChangeRequestDto } from "./dto/decide-bank-account-change-request.dto";
import type { DecideIdentityDocumentChangeRequestDto } from "./dto/decide-identity-document-change-request.dto";
import type { RevealSensitiveFieldDto } from "./dto/reveal-sensitive-field.dto";
import type { UpsertInvestmentDeclarationDto } from "./dto/upsert-investment-declaration.dto";
import type { UpsertTaxProfileDto } from "./dto/upsert-tax-profile.dto";
import { IdentityFinanceRepository } from "./identity-finance.repository";

/** Keeps the last 4 characters visible, masks the rest — e.g. "1234567890" -> "••••••7890". */
function maskTail(value: string): string {
  if (value.length <= 4) return "•".repeat(value.length);
  return "•".repeat(value.length - 4) + value.slice(-4);
}

/**
 * v1 slice consolidating 3 catalog domains — national identity + passport/
 * visa/driving license (docs/.../04-national-identity.md), bank accounts
 * (docs/.../06-bank-accounts.md), and tax information (docs/.../07-tax-information.md).
 * Plain fields, no verification/maker-checker workflow. getAll() masks
 * documentNumber/accountNumber server-side by default (W0·E29 data-masking
 * gap closure) — reveal() returns the real value for one specific record and
 * logs the exposure via the Audit Engine, a collapsed slice of the spec's
 * full unmask-approval-workflow (no reason capture, no time-bound reveal —
 * every authorized viewer, self or admin, can reveal on demand).
 */
@Injectable()
export class IdentityFinanceService {
  constructor(
    private readonly repository: IdentityFinanceRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly requestContext: RequestContextService,
    private readonly auditService: AuditService,
  ) {}

  async getAll(employeeId: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    const [identityDocuments, bankAccounts, taxProfile] = await Promise.all([
      this.repository.findIdentityDocuments(tenantId, employeeId),
      this.repository.findBankAccounts(tenantId, employeeId),
      this.repository.findTaxProfile(tenantId, employeeId),
    ]);
    return {
      identityDocuments: identityDocuments.map((d) => ({ ...d, documentNumber: maskTail(d.documentNumber) })),
      bankAccounts: bankAccounts.map((b) => ({ ...b, accountNumber: maskTail(b.accountNumber) })),
      taxProfile,
    };
  }

  async reveal(employeeId: string, dto: RevealSensitiveFieldDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);

    if (dto.recordType === "IdentityDocument") {
      const documents = await this.repository.findIdentityDocuments(tenantId, employeeId);
      const record = documents.find((d) => d.id === dto.recordId);
      if (!record) throw new NotFoundAppError("OBJ-IDENTITY-DOCUMENT", "Identity document not found.");
      await this.auditService.record({ entityType: "IdentityDocument", entityId: record.id, action: "SensitiveFieldRevealed" });
      return { field: "documentNumber", value: record.documentNumber };
    }

    const accounts = await this.repository.findBankAccounts(tenantId, employeeId);
    const record = accounts.find((b) => b.id === dto.recordId);
    if (!record) throw new NotFoundAppError("OBJ-BANK-ACCOUNT", "Bank account not found.");
    await this.auditService.record({ entityType: "BankAccount", entityId: record.id, action: "SensitiveFieldRevealed" });
    return { field: "accountNumber", value: record.accountNumber };
  }

  async addIdentityDocument(employeeId: string, dto: CreateIdentityDocumentDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.createIdentityDocument(tenantId, employeeId, dto);
  }

  async addBankAccount(employeeId: string, dto: CreateBankAccountDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.createBankAccount(tenantId, employeeId, dto);
  }

  async upsertTaxProfile(employeeId: string, dto: UpsertTaxProfileDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.upsertTaxProfile(tenantId, employeeId, dto);
  }

  async listInvestmentDeclarations(employeeId: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.findInvestmentDeclarations(tenantId, employeeId);
  }

  async upsertInvestmentDeclaration(employeeId: string, dto: UpsertInvestmentDeclarationDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.upsertInvestmentDeclaration(tenantId, employeeId, dto);
  }

  /**
   * "Security: Maker-checker workflow for sensitive records" catalog gap
   * closure. A stricter, opt-in path alongside addBankAccount() above (which
   * still writes directly) — a change is staged as Pending and only takes
   * effect once a *different* user approves it.
   */
  async requestBankAccountChange(employeeId: string, dto: CreateBankAccountChangeRequestDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    const { userId } = this.requestContext.store ?? {};
    return this.repository.createBankAccountChangeRequest(tenantId, employeeId, userId!, dto);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listPendingBankAccountChangeRequests() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findPendingBankAccountChangeRequests(tenantId);
  }

  async decideBankAccountChangeRequest(id: string, decision: "Approved" | "Rejected", dto: DecideBankAccountChangeRequestDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const request = await this.repository.findBankAccountChangeRequestById(tenantId, id);
    if (!request) {
      throw new NotFoundAppError("OBJ-BANK-ACCOUNT-CHANGE-REQUEST", "Bank account change request not found.");
    }
    if (request.status !== "Pending") {
      throw new ValidationAppError([
        { field: "id", code: "NOT_PENDING", message: `This request is already ${request.status.toLowerCase()}.` },
      ]);
    }
    if (violatesSegregationOfDuties(request.requestedByUserId, userId)) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (decision === "Approved") {
      await this.repository.createBankAccount(tenantId, request.employeeId, {
        accountHolderName: request.proposedAccountHolderName,
        accountNumber: request.proposedAccountNumber,
        ifscCode: request.proposedIfscCode ?? undefined,
        bankName: request.proposedBankName,
        branchName: request.proposedBranchName ?? undefined,
      });
    }

    return this.repository.updateBankAccountChangeRequestStatus(tenantId, id, {
      status: decision,
      decidedByUserId: userId!,
      decisionNote: dto.note,
    });
  }

  /** "Maker-checker for identity document number changes" catalog gap closure — same maker-checker shape as bank account changes. */
  async requestIdentityDocumentChange(employeeId: string, dto: CreateIdentityDocumentChangeRequestDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    const { userId } = this.requestContext.store ?? {};
    return this.repository.createIdentityDocumentChangeRequest(tenantId, employeeId, dto.identityDocumentId, userId!, dto.documentNumber);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listPendingIdentityDocumentChangeRequests() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findPendingIdentityDocumentChangeRequests(tenantId);
  }

  async decideIdentityDocumentChangeRequest(id: string, decision: "Approved" | "Rejected", dto: DecideIdentityDocumentChangeRequestDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const request = await this.repository.findIdentityDocumentChangeRequestById(tenantId, id);
    if (!request) {
      throw new NotFoundAppError("OBJ-IDENTITY-DOCUMENT-CHANGE-REQUEST", "Identity document change request not found.");
    }
    if (request.status !== "Pending") {
      throw new ValidationAppError([
        { field: "id", code: "NOT_PENDING", message: `This request is already ${request.status.toLowerCase()}.` },
      ]);
    }
    if (violatesSegregationOfDuties(request.requestedByUserId, userId)) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (decision === "Approved") {
      await this.repository.updateIdentityDocumentNumber(tenantId, request.identityDocumentId, request.proposedDocumentNumber);
    }

    return this.repository.updateIdentityDocumentChangeRequestStatus(tenantId, id, {
      status: decision,
      decidedByUserId: userId!,
      decisionNote: dto.note,
    });
  }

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
