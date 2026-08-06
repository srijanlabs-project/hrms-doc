import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateAlertRuleDto } from "./dto/create-alert-rule.dto";

/** "Monitoring" catalog gap closure — data access only. */
@Injectable()
export class MonitoringRepository {
  constructor(private readonly prisma: PrismaService) {}

  findSnapshots(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.metricSnapshot.findMany({ where: { tenantId }, orderBy: { capturedAt: "desc" }, take: 50 }),
    );
  }

  createSnapshot(tenantId: string, data: { errorCount: number; requestCount: number; avgLatencyMs: number }) {
    return this.prisma.withTenant(tenantId, (tx) => tx.metricSnapshot.create({ data: { ...data, tenantId } }));
  }

  findActiveAlertRules(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.alertRule.findMany({ where: { tenantId, isActive: true } }));
  }

  findAllAlertRules(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.alertRule.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }));
  }

  createAlertRule(tenantId: string, dto: CreateAlertRuleDto) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.alertRule.create({ data: { tenantId, name: dto.name, metric: dto.metric, thresholdValue: dto.thresholdValue } }),
    );
  }
}
