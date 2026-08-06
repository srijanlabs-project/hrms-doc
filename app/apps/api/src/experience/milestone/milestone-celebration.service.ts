import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { AuthRepository } from "../../auth/auth.repository";
import { NotificationService } from "../../notifications/notification.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { MilestoneCelebrationRepository } from "./milestone-celebration.repository";

/**
 * "Milestone celebration campaigns" catalog gap closure — auto-detects
 * today's work anniversaries and birthdays among Active employees, records
 * one MilestoneCelebration row per match, and notifies the celebrated
 * employee. Runs once daily across every tenant; createIfNew's unique-
 * constraint catch keeps a same-day re-run a no-op.
 */
@Injectable()
export class MilestoneCelebrationService {
  private readonly logger = new Logger(MilestoneCelebrationService.name);

  constructor(
    private readonly repository: MilestoneCelebrationRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly notificationService: NotificationService,
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_7AM)
  async runDailyForAllTenants(): Promise<void> {
    const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
    for (const { id: tenantId } of tenants) {
      await this.detectAndCelebrate(tenantId).catch((err) => this.logger.error(`Milestone detection failed for tenant ${tenantId}`, err));
    }
  }

  /** Ops "run now" trigger — always scoped to the caller's own tenant. */
  async runNow(): Promise<void> {
    const { tenantId } = this.requireAuthenticated();
    await this.detectAndCelebrate(tenantId);
  }

  async listRecent() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findRecent(tenantId);
  }

  private async detectAndCelebrate(tenantId: string): Promise<void> {
    const today = new Date();
    const month = today.getUTCMonth();
    const day = today.getUTCDate();
    const celebratedOn = new Date(Date.UTC(today.getUTCFullYear(), month, day));
    const employees = (await this.employeeRepository.findAll(tenantId)).filter((e) => e.status === "Active");

    for (const employee of employees) {
      if (employee.joiningDate) {
        const joined = new Date(employee.joiningDate);
        const years = celebratedOn.getUTCFullYear() - joined.getUTCFullYear();
        if (years >= 1 && joined.getUTCMonth() === month && joined.getUTCDate() === day) {
          await this.celebrate(tenantId, employee.id, "WorkAnniversary", celebratedOn, years, `Congratulations on ${years} year(s) with the company!`);
        }
      }
      if (employee.dateOfBirth) {
        const dob = new Date(employee.dateOfBirth);
        if (dob.getUTCMonth() === month && dob.getUTCDate() === day) {
          await this.celebrate(tenantId, employee.id, "Birthday", celebratedOn, undefined, "Happy Birthday!");
        }
      }
    }
  }

  private async celebrate(
    tenantId: string,
    employeeId: string,
    milestoneType: "WorkAnniversary" | "Birthday",
    celebratedOn: Date,
    milestoneYears: number | undefined,
    message: string,
  ): Promise<void> {
    const created = await this.repository.createIfNew(tenantId, { employeeId, milestoneType, milestoneYears, celebratedOn, message });
    if (!created) return;
    const user = await this.authRepository.findUserByEmployeeId(tenantId, employeeId);
    if (user) {
      await this.notificationService.notify(tenantId, user.id, {
        type: `experience.milestone.${milestoneType.toLowerCase()}`,
        title: milestoneType === "WorkAnniversary" ? "Work Anniversary" : "Birthday",
        body: message,
        linkPath: "/experience",
      });
    }
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
