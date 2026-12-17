import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertFileUploadedByCaller } from "../../common/files/file-ownership";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { isValidPan } from "../../payroll/calc/pan-tan-validator";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { violatesSegregationOfDuties } from "../../platform/security/segregation-of-duties";
import { EmployeeRepository } from "../employee/employee.repository";
import { differsFromCurrent, pickAllowedFields } from "../sensitive-change/sensitive-change.service";
import { SensitiveChangeService } from "../sensitive-change/sensitive-change.service";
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

/** The official placeholders used in TDS filings when a real PAN isn't available yet. */
const PAN_PLACEHOLDERS = ["PANNOTAVBL", "PANAPPLIED", "PANINVALID"];

const TAX_IDENTIFIER_FIELDS = ["panNumber", "uan", "pfAccountNumber", "pensionAccountNumber", "esicNumber"] as const;

/** India's financial year runs April–March, e.g. "2026-27". */
function currentFinancialYear(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const start = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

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
    private readonly sensitiveChanges: SensitiveChangeService,
    private readonly prisma: PrismaService,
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
      taxProfile: taxProfile ? this.maskTaxProfile(taxProfile) : taxProfile,
    };
  }

  /** PAN / UAN / PF / pension / ESIC numbers are sensitive identifiers: masked in every read, revealed per field with an audit entry. */
  private maskTaxProfile<T extends Record<string, unknown>>(profile: T): T {
    const copy: Record<string, unknown> = { ...profile };
    for (const field of TAX_IDENTIFIER_FIELDS) {
      const value = copy[field];
      if (typeof value === "string" && value.length > 0) copy[field] = maskTail(value);
    }
    return copy as T;
  }

  private isHr(): boolean {
    return this.requestContext.roles.some((r) => r === "org_admin" || r === "hr_ops");
  }

  async reveal(employeeId: string, dto: RevealSensitiveFieldDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);

    if (dto.recordType === "TaxProfile") {
      const profile = await this.repository.findTaxProfile(tenantId, employeeId);
      if (!profile || profile.id !== dto.recordId) throw new NotFoundAppError("OBJ-TAX-PROFILE", "Tax profile not found.");
      const field = dto.field ?? "panNumber";
      await this.auditService.record({ entityType: "TaxProfile", entityId: profile.id, action: `SensitiveFieldRevealed:${field}` });
      return { field, value: profile[field] ?? null };
    }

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

  /**
   * HR may record an identity document directly. An employee adding their own
   * stages it: the document is created as "Pending" and a change request lands
   * in HR's existing approval queue — only HR approving it (never the
   * requester) marks it Verified.
   */
  async addIdentityDocument(employeeId: string, dto: CreateIdentityDocumentDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    await this.assertFileAttachable(tenantId, dto.fileId, "fileId");
    const document = await this.repository.createIdentityDocument(tenantId, employeeId, dto);
    if (this.isHr()) return document;
    const { userId } = this.requireAuthenticated();
    const request = await this.repository.createIdentityDocumentChangeRequest(tenantId, employeeId, document.id, userId, dto.documentNumber);
    return { ...document, documentNumber: maskTail(document.documentNumber), pendingApproval: true, changeRequestId: request.id };
  }

  /** HR may add an account directly; an employee's new account is a request that HR must approve before it exists. */
  async addBankAccount(employeeId: string, dto: CreateBankAccountDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    if (this.isHr()) return this.repository.createBankAccount(tenantId, employeeId, dto);
    const { userId } = this.requireAuthenticated();
    const request = await this.repository.createBankAccountChangeRequest(tenantId, employeeId, userId, {
      accountHolderName: dto.accountHolderName,
      accountNumber: dto.accountNumber,
      ifscCode: dto.ifscCode,
      bankName: dto.bankName,
      branchName: dto.branchName,
    });
    return { pendingApproval: true, request };
  }

  async upsertTaxProfile(employeeId: string, dto: UpsertTaxProfileDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    const input: UpsertTaxProfileDto = { ...dto };
    // A client that echoes back the masked value it was shown must never overwrite the real number with the mask.
    if (typeof input.panNumber === "string") {
      const pan = input.panNumber.trim().toUpperCase();
      if (/[^A-Z0-9]/.test(pan)) {
        // Not even alphanumeric (•, *, …) — a masked value echoed back by a client. Never overwrite the real number with it.
        delete input.panNumber;
      } else if (pan !== "" && !isValidPan(pan) && !PAN_PLACEHOLDERS.includes(pan)) {
        // Right characters, wrong shape (e.g. an "XXXXXX234F" mask): reject loudly rather than store junk that would fail Form 16 / TDS filing.
        throw new ValidationAppError([{ field: "panNumber", code: "INVALID_PAN", message: "PAN must look like ABCDE1234F." }]);
      } else {
        input.panNumber = pan;
      }
    }

    // The regime is a once-a-year election: after it is made for a financial year an employee cannot flip it (HR can correct it).
    if (input.taxRegime && !this.isHr()) {
      const fy = input.regimeElectedForFy ?? currentFinancialYear();
      const existing = await this.repository.findTaxProfile(tenantId, employeeId);
      if (existing?.taxRegime && (existing.regimeElectedForFy ?? fy) === fy && existing.taxRegime !== input.taxRegime) {
        throw new AppError({
          errorRef: "ERR-TAX-001",
          code: "TAX-001",
          category: "state-conflict",
          severity: "medium",
          httpStatus: 409,
          message: `You have already chosen the ${existing.taxRegime} regime for FY ${fy}. The choice can be changed only once a year — contact HR if it needs correcting.`,
          retryable: false,
          tenantSafe: true,
          objectRef: "OBJ-TAX-PROFILE",
        });
      }
      input.regimeElectedForFy = fy;
    }

    // PAN and tax-residency country feed TDS / Form 16: an employee's edit is staged for HR approval instead of being applied; HR edits directly.
    let pending: Awaited<ReturnType<SensitiveChangeService["stage"]>> | undefined;
    if (!this.isHr()) {
      const existing = await this.repository.findTaxProfile(tenantId, employeeId);
      const proposed = pickAllowedFields("TaxProfile", input as Record<string, unknown>);
      const changed: Record<string, string> = {};
      if (differsFromCurrent(proposed.panNumber, existing?.panNumber)) changed.panNumber = proposed.panNumber!;
      if (differsFromCurrent(proposed.taxResidencyCountry, existing?.taxResidencyCountry)) changed.taxResidencyCountry = proposed.taxResidencyCountry!;
      delete input.panNumber;
      delete input.taxResidencyCountry;
      if (Object.keys(changed).length > 0) {
        pending = await this.sensitiveChanges.stage(tenantId, employeeId, this.requireAuthenticated().userId, "TaxProfile", changed);
      }
    }

    const hasDirectFields = Object.values(input).some((v) => v !== undefined);
    const saved = hasDirectFields
      ? await this.repository.upsertTaxProfile(tenantId, employeeId, input)
      : await this.repository.findTaxProfile(tenantId, employeeId);
    const masked = saved ? this.maskTaxProfile(saved) : saved;
    return pending ? { ...(masked ?? {}), pendingApproval: true, changeRequest: pending } : masked;
  }

  async listInvestmentDeclarations(employeeId: string) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    return this.repository.findInvestmentDeclarations(tenantId, employeeId);
  }

  async upsertInvestmentDeclaration(employeeId: string, dto: UpsertInvestmentDeclarationDto) {
    const tenantId = await this.assertSelfOrAdmin(employeeId);
    await this.assertFileAttachable(tenantId, dto.proofFileId, "proofFileId");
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
    // The document must be one of THIS employee's — otherwise a request against someone else's document id would overwrite their number on approval.
    const document = await this.repository.findIdentityDocumentById(tenantId, dto.identityDocumentId);
    if (!document || document.employeeId !== employeeId) {
      throw new NotFoundAppError("OBJ-IDENTITY-DOCUMENT", "Identity document not found.");
    }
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

    const document = await this.repository.findIdentityDocumentById(tenantId, request.identityDocumentId);
    if (decision === "Approved") {
      await this.repository.updateIdentityDocumentNumber(tenantId, request.identityDocumentId, request.proposedDocumentNumber);
      // A brand-new document an employee added is only trusted once HR has approved it.
      if (document?.status === "Pending") await this.repository.updateIdentityDocumentStatus(tenantId, document.id, "Verified");
    } else if (document?.status === "Pending") {
      await this.repository.updateIdentityDocumentStatus(tenantId, document.id, "Rejected");
    }

    return this.repository.updateIdentityDocumentChangeRequestStatus(tenantId, id, {
      status: decision,
      decidedByUserId: userId!,
      decisionNote: dto.note,
    });
  }

  /** A client-supplied file id may only be bound if the caller uploaded it (HR exempt). */
  private async assertFileAttachable(tenantId: string, fileId: string | undefined, field: string): Promise<void> {
    if (!fileId) return;
    const { userId } = this.requireAuthenticated();
    await assertFileUploadedByCaller(this.prisma, { tenantId, userId, fileId, field });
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
