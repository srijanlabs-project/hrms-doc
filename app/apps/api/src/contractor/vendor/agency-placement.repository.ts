import { Injectable } from "@nestjs/common";
import type { AgencyPlacement, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type AgencyPlacementWithRefs = AgencyPlacement & {
  vendor: { id: string; name: string };
  externalWorker: { id: string; fullName: string };
};

const includeRefs = {
  vendor: { select: { id: true, name: true } },
  externalWorker: { select: { id: true, fullName: true } },
} satisfies Prisma.AgencyPlacementInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class AgencyPlacementRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.AgencyPlacementUncheckedCreateInput, "tenantId">): Promise<AgencyPlacementWithRefs> {
    return this.prisma.withTenant(tenantId, (tx) => tx.agencyPlacement.create({ data: { ...data, tenantId }, include: includeRefs }));
  }

  findAll(tenantId: string, vendorId?: string): Promise<AgencyPlacementWithRefs[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.agencyPlacement.findMany({ where: { tenantId, vendorId }, include: includeRefs, orderBy: { placementDate: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<AgencyPlacementWithRefs | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.agencyPlacement.findFirst({ where: { id, tenantId }, include: includeRefs }));
  }

  findByExternalWorkerId(tenantId: string, externalWorkerId: string): Promise<AgencyPlacement | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.agencyPlacement.findFirst({ where: { externalWorkerId, tenantId } }));
  }

  end(tenantId: string, id: string): Promise<AgencyPlacement> {
    return this.prisma.withTenant(tenantId, (tx) => tx.agencyPlacement.update({ where: { id }, data: { status: "Ended" } }));
  }
}
