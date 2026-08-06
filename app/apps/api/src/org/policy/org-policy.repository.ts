import { Injectable } from "@nestjs/common";
import type { OrgPolicy } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateOrgPolicyDto } from "./dto/create-org-policy.dto";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class OrgPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<OrgPolicy[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.orgPolicy.findMany({ where: { tenantId, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<OrgPolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.orgPolicy.findFirst({ where: { id, tenantId, deletedAt: null } }),
    );
  }

  create(tenantId: string, dto: CreateOrgPolicyDto): Promise<OrgPolicy> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.orgPolicy.create({
        data: {
          tenantId,
          category: dto.category,
          title: dto.title,
          content: dto.content,
          effectiveFrom: new Date(dto.effectiveFrom),
          status: dto.asDraft ? "Draft" : "Active",
        },
      }),
    );
  }

  archive(tenantId: string, id: string): Promise<OrgPolicy> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.orgPolicy.update({ where: { id }, data: { status: "Archived" } }),
    );
  }

  /** "Organization policies" catalog gap closure — draft/publish/versioning, same convention as LeavePolicy. */
  findActiveAtSameScope(tenantId: string, draft: Pick<OrgPolicy, "category">): Promise<OrgPolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.orgPolicy.findFirst({ where: { tenantId, category: draft.category, status: "Active", deletedAt: null } }),
    );
  }

  async publish(tenantId: string, draftId: string, previousId: string | null, nextVersion: number): Promise<OrgPolicy> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      if (previousId) {
        await tx.orgPolicy.update({ where: { id: previousId }, data: { status: "Archived" } });
      }
      return tx.orgPolicy.update({ where: { id: draftId }, data: { status: "Active", version: nextVersion } });
    });
  }

  findAcknowledgment(tenantId: string, orgPolicyId: string, employeeId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.policyAcknowledgment.findFirst({ where: { tenantId, orgPolicyId, employeeId } }),
    );
  }

  createAcknowledgment(tenantId: string, orgPolicyId: string, employeeId: string, acknowledgedName: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.policyAcknowledgment.create({ data: { tenantId, orgPolicyId, employeeId, acknowledgedName } }),
    );
  }

  findAcknowledgmentsForPolicy(tenantId: string, orgPolicyId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.policyAcknowledgment.findMany({
        where: { tenantId, orgPolicyId },
        orderBy: { acknowledgedAt: "desc" },
      }),
    );
  }
}
