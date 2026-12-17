import { ValidationAppError } from "../../platform/errors/errors";
import type { PrismaService } from "../../platform/prisma/prisma.service";

const HR_ROLES = ["org_admin", "hr_ops"];

export function isFileOwnershipExempt(roles: readonly string[]): boolean {
  return roles.some((r) => HR_ROLES.includes(r));
}

/**
 * Object-level check for "attach an already-uploaded file to a record": the StoredFile must exist in the
 * tenant and have been uploaded by the caller (HR roles are exempt — they attach on behalf of others).
 * Without this a user can attach, and so exfiltrate, any other user's file id via the record's file link.
 * Deliberately reports "not found" for both missing and foreign files so ids cannot be probed.
 */
export async function assertFileUploadedByCaller(
  prisma: Pick<PrismaService, "withTenant">,
  params: { tenantId: string; userId: string; fileId: string | null | undefined; field?: string },
): Promise<void> {
  const { tenantId, userId, fileId } = params;
  if (!fileId) return;
  const field = params.field ?? "fileId";
  const { file, roles } = await prisma.withTenant(tenantId, async (tx) => ({
    file: await tx.storedFile.findFirst({ where: { id: fileId, tenantId }, select: { uploadedByUserId: true } }),
    roles: (await tx.user.findFirst({ where: { id: userId, tenantId, deletedAt: null }, select: { roles: true } }))?.roles ?? [],
  }));
  if (!file) {
    throw new ValidationAppError([{ field, code: "FILE_NOT_FOUND", message: "File not found." }]);
  }
  if (file.uploadedByUserId !== userId && !isFileOwnershipExempt(roles)) {
    throw new ValidationAppError([{ field, code: "FILE_NOT_FOUND", message: "File not found." }]);
  }
}
