import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../platform/prisma/prisma.service";

/** "Shops and establishment / Factory / Country-specific compliance" catalog gap closure — data access only. */
@Injectable()
export class StatutoryLicenseRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.statutoryLicense.findMany({ where: { tenantId }, orderBy: { validUntil: "asc" } }),
    );
  }

  create(tenantId: string, data: Omit<Prisma.StatutoryLicenseUncheckedCreateInput, "tenantId">) {
    return this.prisma.withTenant(tenantId, (tx) => tx.statutoryLicense.create({ data: { ...data, tenantId } }));
  }

  findById(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.statutoryLicense.findFirst({ where: { tenantId, id } }));
  }

  /** Any Active license whose validUntil falls within its own renewalReminderDays window. */
  findDueForRenewal(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const licenses = await tx.statutoryLicense.findMany({ where: { tenantId, status: "Active" } });
      const now = new Date();
      return licenses.filter((license) => {
        const reminderStart = new Date(license.validUntil.getTime() - license.renewalReminderDays * 24 * 60 * 60 * 1000);
        return now >= reminderStart;
      });
    });
  }
}
