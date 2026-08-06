import { Injectable } from "@nestjs/common";
import type { RecruitmentVendor } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class VendorRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<RecruitmentVendor[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.recruitmentVendor.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    );
  }

  findActive(tenantId: string): Promise<RecruitmentVendor[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.recruitmentVendor.findMany({ where: { tenantId, status: "Active" }, orderBy: { name: "asc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<RecruitmentVendor | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.recruitmentVendor.findFirst({ where: { id, tenantId } }));
  }

  create(
    tenantId: string,
    data: {
      name: string;
      contactPerson?: string;
      email?: string;
      phone?: string;
      commissionPercent?: number;
    },
  ): Promise<RecruitmentVendor> {
    return this.prisma.withTenant(tenantId, (tx) => tx.recruitmentVendor.create({ data: { tenantId, ...data } }));
  }

  updateStatus(tenantId: string, id: string, status: string): Promise<RecruitmentVendor> {
    return this.prisma.withTenant(tenantId, (tx) => tx.recruitmentVendor.update({ where: { id }, data: { status } }));
  }
}
