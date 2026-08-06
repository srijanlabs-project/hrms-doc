import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** "Screening" catalog gap closure — data access only. */
@Injectable()
export class ScreeningChecklistRepository {
  constructor(private readonly prisma: PrismaService) {}

  findForApplication(tenantId: string, applicationId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.screeningChecklistItem.findMany({ where: { tenantId, applicationId }, orderBy: { createdAt: "asc" } }),
    );
  }

  create(tenantId: string, applicationId: string, label: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.screeningChecklistItem.create({ data: { tenantId, applicationId, label } }),
    );
  }

  findById(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.screeningChecklistItem.findFirst({ where: { tenantId, id } }));
  }

  complete(tenantId: string, id: string, userId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.screeningChecklistItem.update({
        where: { id },
        data: { isComplete: true, completedByUserId: userId, completedAt: new Date() },
      }),
    );
  }
}
