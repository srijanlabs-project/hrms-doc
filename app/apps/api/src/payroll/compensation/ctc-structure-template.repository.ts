import { Injectable } from "@nestjs/common";
import type { CtcStructureTemplate, CtcStructureTemplateComponent, CtcComponentDefinition, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type TemplateComponentWithDefinition = CtcStructureTemplateComponent & {
  componentDefinition: CtcComponentDefinition;
};

export type TemplateWithComponents = CtcStructureTemplate & {
  components: TemplateComponentWithDefinition[];
};

const includeComponents = {
  components: { include: { componentDefinition: true } },
} satisfies Prisma.CtcStructureTemplateInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CtcStructureTemplateRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** One template per grade — replaces the existing one outright (delete-then-create in one transaction) rather than versioning; only the current template is ever read. */
  async createOrReplace(
    tenantId: string,
    data: { gradeId: string; name: string; components: { componentDefinitionId: string; basis: string; value: number }[] },
  ): Promise<TemplateWithComponents> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.ctcStructureTemplate.deleteMany({ where: { tenantId, gradeId: data.gradeId } });
      return tx.ctcStructureTemplate.create({
        data: {
          tenantId,
          gradeId: data.gradeId,
          name: data.name,
          components: {
            create: data.components.map((c) => ({
              tenantId,
              componentDefinitionId: c.componentDefinitionId,
              basis: c.basis,
              value: c.value,
            })),
          },
        },
        include: includeComponents,
      });
    });
  }

  findByGrade(tenantId: string, gradeId: string): Promise<TemplateWithComponents | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcStructureTemplate.findFirst({ where: { tenantId, gradeId, status: "Active" }, include: includeComponents }),
    ) as Promise<TemplateWithComponents | null>;
  }

  list(tenantId: string): Promise<TemplateWithComponents[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcStructureTemplate.findMany({ where: { tenantId }, include: includeComponents, orderBy: { createdAt: "desc" } }),
    ) as Promise<TemplateWithComponents[]>;
  }
}
