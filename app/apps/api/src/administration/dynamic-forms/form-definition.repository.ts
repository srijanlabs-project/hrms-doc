import { Injectable } from "@nestjs/common";
import type { CustomFieldDefinition, FormDefinition, FormFieldPlacement } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type FormDefinitionWithPlacements = FormDefinition & {
  placements: (FormFieldPlacement & { customFieldDefinition: CustomFieldDefinition })[];
};

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class FormDefinitionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { entityType: string; name: string; description?: string }): Promise<FormDefinition> {
    return this.prisma.withTenant(tenantId, (tx) => tx.formDefinition.create({ data: { ...data, tenantId } }));
  }

  findForEntity(tenantId: string, entityType: string): Promise<FormDefinition[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.formDefinition.findMany({ where: { tenantId, entityType }, orderBy: { createdAt: "asc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<FormDefinitionWithPlacements | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.formDefinition.findFirst({
        where: { id, tenantId },
        include: { placements: { include: { customFieldDefinition: true }, orderBy: { sortOrder: "asc" } } },
      }),
    );
  }

  addPlacement(
    tenantId: string,
    formDefinitionId: string,
    data: { customFieldDefinitionId: string; sortOrder: number; sectionLabel?: string; isRequiredOverride?: boolean },
  ): Promise<FormFieldPlacement> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.formFieldPlacement.create({ data: { ...data, tenantId, formDefinitionId } }),
    );
  }

  removePlacement(tenantId: string, formDefinitionId: string, placementId: string): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formFieldPlacement.deleteMany({ where: { id: placementId, tenantId, formDefinitionId } });
    });
  }
}
