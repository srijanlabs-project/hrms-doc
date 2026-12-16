import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const HR_ROLES = ["org_admin", "hr_ops"];

/**
 * Who may read an uploaded file. Default-deny, with these ways in:
 *  1. HR (org_admin / hr_ops).
 *  2. A file attached to an employee document that HR has tiered
 *     Restricted/Confidential is HR-only — the tier overrides everything else,
 *     including the uploader.
 *  3. The person who uploaded it.
 *  4. Company-wide content: branding, feed photos, culture library, and the
 *     files of *published* company documents.
 *  5. The employee a personal record belongs to (their documents, ID scans,
 *     letters, health evidence, investment proofs, certificates).
 *  6. An expense receipt: the claimant and the approver assigned to it.
 * Anything else — including a perfectly valid file id guessed or shared — is
 * answered as "not found" so the endpoint doesn't confirm a file exists.
 */
@Injectable()
export class FileAccessService {
  constructor(private readonly prisma: PrismaService) {}

  canView(tenantId: string, userId: string, fileId: string): Promise<boolean> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const user = await tx.user.findFirst({ where: { id: userId, tenantId }, select: { employeeId: true, roles: true } });
      if (!user) return false;
      if (user.roles.some((r) => HR_ROLES.includes(r))) return true;

      const file = await tx.storedFile.findFirst({ where: { id: fileId, tenantId }, select: { uploadedByUserId: true } });
      if (!file) return false;

      const tiered = await tx.employeeDocument.findFirst({ where: { tenantId, fileId }, select: { employeeId: true, accessTier: true } });
      if (tiered && tiered.accessTier !== "Standard") return false;

      if (file.uploadedByUserId === userId) return true;

      // Company-wide content.
      if (await tx.tenantBranding.findFirst({ where: { tenantId, OR: [{ logoFileId: fileId }, { faviconFileId: fileId }] }, select: { id: true } })) return true;
      if (await tx.feedPost.findFirst({ where: { tenantId, fileId }, select: { id: true } })) return true;
      if (await tx.cultureLibraryItem.findFirst({ where: { tenantId, fileId }, select: { id: true } })) return true;
      if (await tx.documentVersion.findFirst({ where: { tenantId, fileId, document: { status: "Published" } }, select: { id: true } })) return true;

      const me = user.employeeId;
      if (!me) return false;

      // Personal records: the employee they belong to.
      if (tiered?.employeeId === me) return true;
      if (await tx.identityDocument.findFirst({ where: { tenantId, fileId, employeeId: me }, select: { id: true } })) return true;
      if (await tx.generatedDocument.findFirst({ where: { tenantId, fileId, employeeId: me }, select: { id: true } })) return true;
      if (await tx.healthRecord.findFirst({ where: { tenantId, evidenceFileId: fileId, employeeId: me }, select: { id: true } })) return true;
      if (await tx.investmentDeclaration.findFirst({ where: { tenantId, proofFileId: fileId, employeeId: me }, select: { id: true } })) return true;
      if (await tx.certificationRecord.findFirst({ where: { tenantId, evidenceFileId: fileId, employeeId: me }, select: { id: true } })) return true;

      // Receipts: the claimant, or the approver assigned to the claim.
      if (await tx.expenseClaim.findFirst({ where: { tenantId, receiptFileId: fileId, OR: [{ employeeId: me }, { approverId: me }] }, select: { id: true } })) return true;

      return false;
    });
  }
}
