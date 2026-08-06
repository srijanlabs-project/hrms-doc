import { Injectable } from "@nestjs/common";
import type { CustomFieldDefinition, CustomFieldValue, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CustomFieldRepository {
  constructor(private readonly prisma: PrismaService) {}

  createDefinition(
    tenantId: string,
    data: Omit<Prisma.CustomFieldDefinitionUncheckedCreateInput, "tenantId">,
  ): Promise<CustomFieldDefinition> {
    return this.prisma.withTenant(tenantId, (tx) => tx.customFieldDefinition.create({ data: { ...data, tenantId } }));
  }

  findDefinitionsForEntity(tenantId: string, entityType: string): Promise<CustomFieldDefinition[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.customFieldDefinition.findMany({ where: { tenantId, entityType }, orderBy: { createdAt: "asc" } }),
    );
  }

  findDefinitionById(tenantId: string, id: string): Promise<CustomFieldDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.customFieldDefinition.findFirst({ where: { id, tenantId } }));
  }

  upsertValue(tenantId: string, definitionId: string, recordId: string, value: string): Promise<CustomFieldValue> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.customFieldValue.upsert({
        where: { definitionId_recordId: { definitionId, recordId } },
        create: { tenantId, definitionId, recordId, value },
        update: { value },
      }),
    );
  }

  findValuesForRecord(tenantId: string, entityType: string, recordId: string): Promise<(CustomFieldValue & { definition: CustomFieldDefinition })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.customFieldValue.findMany({
        where: { tenantId, recordId, definition: { entityType } },
        include: { definition: true },
      }),
    );
  }
}
