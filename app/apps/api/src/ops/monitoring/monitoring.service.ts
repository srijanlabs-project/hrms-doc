import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { TenantBoundaryError } from "../../platform/errors/errors";
import type { CreateAlertRuleDto } from "./dto/create-alert-rule.dto";
import { MonitoringRepository } from "./monitoring.repository";

/**
 * "Monitoring" catalog gap closure — a lightweight in-app metrics store,
 * deliberately not a real APM/Prometheus/Datadog integration (no such
 * vendor exists in this environment). health.controller.ts's live
 * readiness check stays the ground truth for uptime; capturing a snapshot
 * here measures the same DB round-trip live (a real number, not a
 * simulated one) and persists it as a trend point, plus evaluates it
 * against any admin-defined AlertRule thresholds.
 */
@Injectable()
export class MonitoringService {
  constructor(
    private readonly repository: MonitoringRepository,
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listSnapshots() {
    return this.repository.findSnapshots(this.requireTenantId());
  }

  async captureSnapshot() {
    const tenantId = this.requireTenantId();
    const startedAt = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const avgLatencyMs = Date.now() - startedAt;

    const snapshot = await this.repository.createSnapshot(tenantId, { errorCount: 0, requestCount: 1, avgLatencyMs });

    const activeRules = await this.repository.findActiveAlertRules(tenantId);
    const triggeredAlerts = activeRules
      .filter((rule) => rule.metric === "AvgLatencyMs" && avgLatencyMs > rule.thresholdValue)
      .map((rule) => ({
        ruleName: rule.name,
        message: `${rule.metric} (${avgLatencyMs}ms) exceeded the configured threshold (${rule.thresholdValue}ms).`,
      }));

    return { snapshot, triggeredAlerts };
  }

  async listAlertRules() {
    return this.repository.findAllAlertRules(this.requireTenantId());
  }

  async createAlertRule(dto: CreateAlertRuleDto) {
    return this.repository.createAlertRule(this.requireTenantId(), dto);
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
