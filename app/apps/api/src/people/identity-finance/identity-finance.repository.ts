import { Injectable } from "@nestjs/common";
import type { BankAccount, BankAccountChangeRequest, IdentityDocument, InvestmentDeclaration, TaxProfile } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { EncryptionService } from "../../platform/security/encryption.service";
import type { CreateBankAccountChangeRequestDto } from "./dto/create-bank-account-change-request.dto";
import type { CreateBankAccountDto } from "./dto/create-bank-account.dto";
import type { CreateIdentityDocumentDto } from "./dto/create-identity-document.dto";
import type { UpsertInvestmentDeclarationDto } from "./dto/upsert-investment-declaration.dto";
import type { UpsertTaxProfileDto } from "./dto/upsert-tax-profile.dto";

/**
 * Data access only, except for one deliberate exception: accountNumber is
 * encrypted at rest (see platform/security/encryption.service.ts). That
 * encrypt/decrypt is a storage-format detail, not business logic — every
 * caller of this repository (identity-finance.service.ts, payroll's
 * finance-export and payslip generation) keeps receiving/passing plaintext
 * exactly as before, so none of them needed to change.
 */
@Injectable()
export class IdentityFinanceRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  findIdentityDocuments(tenantId: string, employeeId: string): Promise<IdentityDocument[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocument.findMany({
        where: { tenantId, employeeId },
        orderBy: { createdAt: "desc" },
        include: { file: { select: { id: true, originalName: true, mimeType: true } } },
      }),
    );
  }

  createIdentityDocument(
    tenantId: string,
    employeeId: string,
    dto: CreateIdentityDocumentDto,
  ): Promise<IdentityDocument> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocument.create({
        data: {
          tenantId,
          employeeId,
          documentType: dto.documentType,
          documentNumber: dto.documentNumber,
          issuingCountry: dto.issuingCountry,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : undefined,
          fileId: dto.fileId,
        },
      }),
    );
  }

  private decryptAccountNumber(account: BankAccount): BankAccount {
    return { ...account, accountNumber: this.encryption.decrypt(account.accountNumber) };
  }

  async findBankAccounts(tenantId: string, employeeId: string): Promise<BankAccount[]> {
    const accounts = await this.prisma.withTenant(tenantId, (tx) =>
      tx.bankAccount.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "desc" } }),
    );
    return accounts.map((a) => this.decryptAccountNumber(a));
  }

  async createBankAccount(tenantId: string, employeeId: string, dto: CreateBankAccountDto): Promise<BankAccount> {
    const account = await this.prisma.withTenant(tenantId, async (tx) => {
      if (dto.isPrimary !== false) {
        await tx.bankAccount.updateMany({ where: { tenantId, employeeId, isPrimary: true }, data: { isPrimary: false } });
      }
      return tx.bankAccount.create({
        data: {
          tenantId,
          employeeId,
          accountHolderName: dto.accountHolderName,
          accountNumber: this.encryption.encrypt(dto.accountNumber),
          ifscCode: dto.ifscCode,
          bankName: dto.bankName,
          branchName: dto.branchName,
          isPrimary: dto.isPrimary ?? true,
        },
      });
    });
    return this.decryptAccountNumber(account);
  }

  /** For payroll bank-file export — every Active primary account across a batch of employees in one query. */
  async findPrimaryForEmployeeIds(tenantId: string, employeeIds: string[]): Promise<BankAccount[]> {
    if (employeeIds.length === 0) return [];
    const accounts = await this.prisma.withTenant(tenantId, (tx) =>
      tx.bankAccount.findMany({ where: { tenantId, employeeId: { in: employeeIds }, isPrimary: true, status: "Active" } }),
    );
    return accounts.map((a) => this.decryptAccountNumber(a));
  }

  findTaxProfile(tenantId: string, employeeId: string): Promise<TaxProfile | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.taxProfile.findFirst({ where: { tenantId, employeeId } }));
  }

  upsertTaxProfile(tenantId: string, employeeId: string, dto: UpsertTaxProfileDto): Promise<TaxProfile> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.taxProfile.upsert({
        where: { employeeId },
        create: { tenantId, employeeId, ...dto },
        update: dto,
      }),
    );
  }

  findInvestmentDeclarations(tenantId: string, employeeId: string): Promise<InvestmentDeclaration[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.investmentDeclaration.findMany({ where: { tenantId, employeeId }, orderBy: { financialYear: "desc" } }),
    );
  }

  findInvestmentDeclarationForFy(tenantId: string, employeeId: string, financialYear: string): Promise<InvestmentDeclaration | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.investmentDeclaration.findFirst({ where: { tenantId, employeeId, financialYear } }),
    );
  }

  /** "PAN/TAN validation + filing-readiness dashboard" catalog gap closure — every employee's TaxProfile in one query. */
  findTaxProfilesForEmployeeIds(tenantId: string, employeeIds: string[]): Promise<TaxProfile[]> {
    if (employeeIds.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) => tx.taxProfile.findMany({ where: { tenantId, employeeId: { in: employeeIds } } }));
  }

  findInvestmentDeclarationsForFyBatch(tenantId: string, employeeIds: string[], financialYear: string): Promise<InvestmentDeclaration[]> {
    if (employeeIds.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.investmentDeclaration.findMany({ where: { tenantId, employeeId: { in: employeeIds }, financialYear } }),
    );
  }

  upsertInvestmentDeclaration(
    tenantId: string,
    employeeId: string,
    dto: UpsertInvestmentDeclarationDto,
  ): Promise<InvestmentDeclaration> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.investmentDeclaration.upsert({
        where: { tenantId_employeeId_financialYear: { tenantId, employeeId, financialYear: dto.financialYear } },
        create: { tenantId, employeeId, ...dto },
        update: { ...dto, status: dto.proofFileId ? "ProofSubmitted" : undefined },
      }),
    );
  }

  private decryptChangeRequest(request: BankAccountChangeRequest): BankAccountChangeRequest {
    return { ...request, proposedAccountNumber: this.encryption.decrypt(request.proposedAccountNumber) };
  }

  async createBankAccountChangeRequest(
    tenantId: string,
    employeeId: string,
    requestedByUserId: string,
    dto: CreateBankAccountChangeRequestDto,
  ): Promise<BankAccountChangeRequest> {
    const request = await this.prisma.withTenant(tenantId, (tx) =>
      tx.bankAccountChangeRequest.create({
        data: {
          tenantId,
          employeeId,
          proposedAccountHolderName: dto.accountHolderName,
          proposedAccountNumber: this.encryption.encrypt(dto.accountNumber),
          proposedIfscCode: dto.ifscCode,
          proposedBankName: dto.bankName,
          proposedBranchName: dto.branchName,
          requestedByUserId,
        },
      }),
    );
    return this.decryptChangeRequest(request);
  }

  async findPendingBankAccountChangeRequests(tenantId: string): Promise<BankAccountChangeRequest[]> {
    const requests = await this.prisma.withTenant(tenantId, (tx) =>
      tx.bankAccountChangeRequest.findMany({ where: { tenantId, status: "Pending" }, orderBy: { createdAt: "asc" } }),
    );
    return requests.map((r) => this.decryptChangeRequest(r));
  }

  async findBankAccountChangeRequestById(tenantId: string, id: string): Promise<BankAccountChangeRequest | null> {
    const request = await this.prisma.withTenant(tenantId, (tx) => tx.bankAccountChangeRequest.findFirst({ where: { id, tenantId } }));
    return request ? this.decryptChangeRequest(request) : null;
  }

  updateBankAccountChangeRequestStatus(
    tenantId: string,
    id: string,
    data: { status: string; decidedByUserId: string; decisionNote?: string },
  ): Promise<BankAccountChangeRequest> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.bankAccountChangeRequest.update({ where: { id }, data: { ...data, decidedAt: new Date() } }),
    );
  }

  /** "Maker-checker for identity document number changes" catalog gap closure — same shape as the bank-account change request above, no encryption (documentNumber isn't encrypted on the live row either). */
  createIdentityDocumentChangeRequest(
    tenantId: string,
    employeeId: string,
    identityDocumentId: string,
    requestedByUserId: string,
    proposedDocumentNumber: string,
  ) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocumentChangeRequest.create({
        data: { tenantId, employeeId, identityDocumentId, proposedDocumentNumber, requestedByUserId },
      }),
    );
  }

  findPendingIdentityDocumentChangeRequests(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocumentChangeRequest.findMany({
        where: { tenantId, status: "Pending" },
        include: { identityDocument: true, employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { createdAt: "asc" },
      }),
    );
  }

  findIdentityDocumentChangeRequestById(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.identityDocumentChangeRequest.findFirst({ where: { id, tenantId } }));
  }

  updateIdentityDocumentChangeRequestStatus(
    tenantId: string,
    id: string,
    data: { status: string; decidedByUserId: string; decisionNote?: string },
  ) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocumentChangeRequest.update({ where: { id }, data: { ...data, decidedAt: new Date() } }),
    );
  }

  findIdentityDocumentById(tenantId: string, id: string): Promise<IdentityDocument | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.identityDocument.findFirst({ where: { id, tenantId } }));
  }

  updateIdentityDocumentStatus(tenantId: string, id: string, status: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.identityDocument.update({ where: { id }, data: { status } }));
  }

  updateIdentityDocumentNumber(tenantId: string, identityDocumentId: string, documentNumber: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.identityDocument.update({ where: { id: identityDocumentId }, data: { documentNumber } }),
    );
  }
}
