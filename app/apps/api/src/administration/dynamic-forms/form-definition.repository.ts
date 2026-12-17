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

  update(tenantId: string, id: string, data: { name?: string; description?: string }): Promise<FormDefinition> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formDefinition.updateMany({ where: { id, tenantId }, data });
      return tx.formDefinition.findFirstOrThrow({ where: { id, tenantId } });
    });
  }

  setStatus(tenantId: string, id: string, status: "Draft" | "Published"): Promise<FormDefinition> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formDefinition.updateMany({
        where: { id, tenantId },
        data: { status, publishedAt: status === "Published" ? new Date() : null },
      });
      return tx.formDefinition.findFirstOrThrow({ where: { id, tenantId } });
    });
  }

  /** Placements go with the form (FK cascade); custom field definitions are untouched. */
  remove(tenantId: string, id: string): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formDefinition.deleteMany({ where: { id, tenantId } });
    });
  }

  findPlacement(tenantId: string, formDefinitionId: string, customFieldDefinitionId: string): Promise<FormFieldPlacement | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.formFieldPlacement.findFirst({ where: { tenantId, formDefinitionId, customFieldDefinitionId } }),
    );
  }

  updatePlacement(
    tenantId: string,
    formDefinitionId: string,
    placementId: string,
    data: { sectionLabel?: string; isRequiredOverride?: boolean | null },
  ): Promise<FormFieldPlacement | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formFieldPlacement.updateMany({ where: { id: placementId, tenantId, formDefinitionId }, data });
      return tx.formFieldPlacement.findFirst({ where: { id: placementId, tenantId, formDefinitionId } });
    });
  }

  /** Rewrites sortOrder to the index of each id in `placementIds`, atomically. Caller has already verified the id set matches the form's placements. */
  reorderPlacements(tenantId: string, formDefinitionId: string, placementIds: string[]): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      for (const [index, id] of placementIds.entries()) {
        await tx.formFieldPlacement.updateMany({ where: { id, tenantId, formDefinitionId }, data: { sortOrder: index } });
      }
    });
  }

  removePlacement(tenantId: string, formDefinitionId: string, placementId: string): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.formFieldPlacement.deleteMany({ where: { id: placementId, tenantId, formDefinitionId } });
    });
  }
}
