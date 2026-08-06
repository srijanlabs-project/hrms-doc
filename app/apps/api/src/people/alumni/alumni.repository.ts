import { Injectable } from "@nestjs/common";
import type { AlumniProfile } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** "Alumni" catalog gap closure — data access only. */
@Injectable()
export class AlumniRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<AlumniProfile[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.alumniProfile.findMany({ where: { tenantId }, orderBy: { exitDate: "desc" } }),
    );
  }

  create(
    tenantId: string,
    data: {
      employeeId: string;
      lastDesignationTitle: string;
      lastDepartmentName: string | null;
      exitDate: Date;
      contactEmail: string;
    },
  ): Promise<AlumniProfile> {
    return this.prisma.withTenant(tenantId, (tx) => tx.alumniProfile.create({ data: { ...data, tenantId } }));
  }

  findDesignationTitle(tenantId: string, designationId: string): Promise<string | null> {
    return this.prisma
      .withTenant(tenantId, (tx) => tx.designation.findFirst({ where: { tenantId, id: designationId } }))
      .then((d) => d?.title ?? null);
  }
}
