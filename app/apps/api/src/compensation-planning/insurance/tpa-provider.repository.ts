import { Injectable } from "@nestjs/common";
import type { Prisma, TpaProvider } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class TpaProviderRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.TpaProviderUncheckedCreateInput, "tenantId">): Promise<TpaProvider> {
    return this.prisma.withTenant(tenantId, (tx) => tx.tpaProvider.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<TpaProvider[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.tpaProvider.findMany({ where: { tenantId }, orderBy: { name: "asc" } }));
  }

  findById(tenantId: string, id: string): Promise<TpaProvider | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.tpaProvider.findFirst({ where: { id, tenantId } }));
  }
}
