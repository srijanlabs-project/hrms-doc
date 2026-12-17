import { Injectable } from "@nestjs/common";
import type { InsuranceClaim, InsuranceEnrollment, InsurancePolicy, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class InsuranceRepository {
  constructor(private readonly prisma: PrismaService) {}

  createPolicy(tenantId: string, data: Omit<Prisma.InsurancePolicyUncheckedCreateInput, "tenantId">): Promise<InsurancePolicy> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insurancePolicy.create({ data: { ...data, tenantId } }));
  }

  findAllPolicies(tenantId: string): Promise<InsurancePolicy[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insurancePolicy.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }));
  }

  findPolicyById(tenantId: string, id: string): Promise<InsurancePolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insurancePolicy.findFirst({ where: { id, tenantId } }));
  }

  createEnrollment(tenantId: string, policyId: string, employeeId: string): Promise<InsuranceEnrollment> {
    return this.setCoverage(tenantId, policyId, employeeId, "Active");
  }

  /** HR's coverage flag: Active = covered, OptedOut = explicitly NOT covered (blocks claims). Idempotent upsert. */
  setCoverage(tenantId: string, policyId: string, employeeId: string, status: "Active" | "OptedOut"): Promise<InsuranceEnrollment> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceEnrollment.upsert({
        where: { policyId_employeeId: { policyId, employeeId } },
        create: { tenantId, policyId, employeeId, status },
        update: { status },
      }),
    );
  }

  findEnrollment(tenantId: string, policyId: string, employeeId: string): Promise<InsuranceEnrollment | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insuranceEnrollment.findFirst({ where: { tenantId, policyId, employeeId } }));
  }

  findEnrollmentsForEmployee(tenantId: string, employeeId: string): Promise<(InsuranceEnrollment & { policy: InsurancePolicy })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceEnrollment.findMany({ where: { tenantId, employeeId }, include: { policy: true }, orderBy: { enrolledAt: "desc" } }),
    );
  }

  findEnrollmentById(
    tenantId: string,
    id: string,
  ): Promise<(InsuranceEnrollment & { policy: InsurancePolicy; employee: { id: string; legalName: string; employeeCode: string } }) | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceEnrollment.findFirst({
        where: { id, tenantId },
        include: { policy: true, employee: { select: { id: true, legalName: true, employeeCode: true } } },
      }),
    );
  }

  findEnrollmentsForPolicy(tenantId: string, policyId: string): Promise<(InsuranceEnrollment & { employee: { id: string; legalName: string; employeeCode: string } })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceEnrollment.findMany({
        where: { tenantId, policyId },
        include: { employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { enrolledAt: "desc" },
      }),
    );
  }

  createClaim(tenantId: string, employeeId: string, data: Omit<Prisma.InsuranceClaimUncheckedCreateInput, "tenantId" | "employeeId">): Promise<InsuranceClaim> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insuranceClaim.create({ data: { ...data, tenantId, employeeId } }));
  }

  findClaimsForEmployee(tenantId: string, employeeId: string): Promise<(InsuranceClaim & { policy: InsurancePolicy })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceClaim.findMany({ where: { tenantId, employeeId }, include: { policy: true }, orderBy: { createdAt: "desc" } }),
    );
  }

  findAllClaims(tenantId: string): Promise<(InsuranceClaim & { policy: InsurancePolicy; employee: { id: string; legalName: string; employeeCode: string } })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.insuranceClaim.findMany({
        where: { tenantId },
        include: { policy: true, employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findClaimById(tenantId: string, id: string): Promise<InsuranceClaim | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insuranceClaim.findFirst({ where: { id, tenantId } }));
  }

  updateClaimStatus(tenantId: string, id: string, data: { status: string; settledAmount?: number }): Promise<InsuranceClaim> {
    return this.prisma.withTenant(tenantId, (tx) => tx.insuranceClaim.update({ where: { id }, data }));
  }
}
