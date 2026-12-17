import { Injectable } from "@nestjs/common";
import type { CustomFieldDefinition, CustomFieldValue, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CustomFieldEntityType } from "./custom-field-entity-types";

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

  /** Does a live (non-deleted) record of this entity type with this id exist in the tenant? Custom values are keyed by a plain UUID, so this is the only guard against orphans. */
  recordExists(tenantId: string, entityType: CustomFieldEntityType, recordId: string): Promise<boolean> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const where = { id: recordId, tenantId };
      switch (entityType) {
        case "Employee":
          return (await tx.employee.count({ where: { ...where, deletedAt: null } })) > 0;
        case "Candidate":
          return (await tx.candidate.count({ where })) > 0;
        case "Asset":
          return (await tx.asset.count({ where: { ...where, deletedAt: null } })) > 0;
        case "Visitor":
          return (await tx.visitor.count({ where })) > 0;
        case "ExpenseClaim":
          return (await tx.expenseClaim.count({ where: { ...where, deletedAt: null } })) > 0;
      }
    });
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
