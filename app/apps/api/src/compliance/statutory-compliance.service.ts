import { Injectable } from "@nestjs/common";
import { round2 } from "../payroll/calc/payroll-calculator";
import { resolveStatutorySlab } from "../payroll/calc/statutory-slab-resolver";
import { CompensationRepository } from "../payroll/compensation/compensation.repository";
import { EmployeeRepository } from "../people/employee/employee.repository";
import { PersonalDetailRepository } from "../people/personal-detail/personal-detail.repository";
import { RequestContextService } from "../platform/context/request-context.service";
import { AuthenticationAppError } from "../platform/errors/errors";
import type { UpdateStatutorySettingsDto } from "./dto/update-statutory-settings.dto";
import type { UpsertStatutorySlabDto } from "./dto/upsert-statutory-slab.dto";
import { StatutoryComplianceRepository } from "./statutory-compliance.repository";
import { StatutorySlabRepository } from "./statutory-slab.repository";

const SETTINGS_DEFAULTS = {
  minimumWageThreshold: 0,
  lwfEmployeeContribution: 0,
  lwfEmployerContribution: 0,
  lwfFrequencyMonths: 6,
  bonusEligibilityCeiling: 0,
  bonusPercent: 8.33,
  tanNumber: null as string | null,
};

/** Payment of Bonus Act, 1965 §12 — bonus is computed on wages capped at this figure (or the minimum wage if higher), never on the full basic. */
const BONUS_WAGE_CEILING = 7_000;

/**
 * Real, computable statutory checks that ride the existing employee/
 * compensation data rather than a task-tracking deadline — a different shape
 * of "compliance" than the monthly ComplianceObligation calendar. Single
 * tenant-wide rate/threshold per check (matching the PT calculator's
 * single-tier simplification): no state-wise minimum-wage or LWF rate
 * tables exist in this v1 slice, so the tenant configures one applicable
 * figure. Gratuity is handled separately, inside FnfService, since it is
 * per-employee-on-exit rather than a tenant-wide periodic figure.
 */
@Injectable()
export class StatutoryComplianceService {
  constructor(
    private readonly repository: StatutoryComplianceRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly compensationRepository: CompensationRepository,
    private readonly personalDetailRepository: PersonalDetailRepository,
    private readonly slabRepository: StatutorySlabRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async listSlabs() {
    const { tenantId } = this.requireAuthenticated();
    return this.slabRepository.findAll(tenantId);
  }

  async upsertSlab(dto: UpsertStatutorySlabDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.slabRepository.upsert(tenantId, dto);
  }

  async getSettings() {
    const { tenantId } = this.requireAuthenticated();
    const settings = await this.repository.find(tenantId);
    return settings ?? { ...SETTINGS_DEFAULTS, id: null, tenantId };
  }

  async updateSettings(dto: UpdateStatutorySettingsDto) {
    const { tenantId } = this.requireAuthenticated();
    const current = await this.getSettings();
    return this.repository.upsert(tenantId, {
      minimumWageThreshold: dto.minimumWageThreshold ?? current.minimumWageThreshold,
      lwfEmployeeContribution: dto.lwfEmployeeContribution ?? current.lwfEmployeeContribution,
      lwfEmployerContribution: dto.lwfEmployerContribution ?? current.lwfEmployerContribution,
      lwfFrequencyMonths: dto.lwfFrequencyMonths ?? current.lwfFrequencyMonths,
      bonusEligibilityCeiling: dto.bonusEligibilityCeiling ?? current.bonusEligibilityCeiling,
      bonusPercent: dto.bonusPercent ?? current.bonusPercent,
      tanNumber: dto.tanNumber ?? current.tanNumber,
    });
  }

  /** State-wise minimum-wage floor when a StatutorySlab exists for the employee's PersonalDetail.currentState (or "Default"); falls back to the flat tenant-wide threshold otherwise — zero behavior change for tenants that haven't configured one. */
  async checkMinimumWages() {
    const { tenantId } = this.requireAuthenticated();
    const [settings, activeEmployees, slabs] = await Promise.all([
      this.getSettings(),
      this.employeeRepository.findActive(tenantId),
      this.slabRepository.findAllForType(tenantId, "MinimumWage"),
    ]);
    const employeeIds = activeEmployees.map((e) => e.id);
    const [compensations, states] = await Promise.all([
      this.compensationRepository.findCurrentForEmployeeIds(tenantId, employeeIds),
      this.personalDetailRepository.findStatesForEmployeeIds(tenantId, employeeIds),
    ]);
    const basicByEmployeeId = new Map(compensations.map((c) => [c.employeeId, c.monthlyBasic]));
    const stateByEmployeeId = new Map(states.map((s) => [s.employeeId, s.currentState]));

    return activeEmployees
      .filter((e) => basicByEmployeeId.has(e.id))
      .map((e) => {
        const monthlyBasic = basicByEmployeeId.get(e.id) as number;
        const slab = resolveStatutorySlab(slabs, stateByEmployeeId.get(e.id));
        const threshold = slab?.amount ?? settings.minimumWageThreshold;
        return {
          employeeId: e.id,
          employeeCode: e.employeeCode,
          legalName: e.legalName,
          monthlyBasic,
          threshold,
          violation: monthlyBasic < threshold,
        };
      });
  }

  /** State-wise LWF rate when a StatutorySlab exists for an employee's state (or "Default"); falls back to the flat tenant-wide contribution otherwise. */
  async computeLwfLiability() {
    const { tenantId } = this.requireAuthenticated();
    const [settings, activeEmployees, slabs] = await Promise.all([
      this.getSettings(),
      this.employeeRepository.findActive(tenantId),
      this.slabRepository.findAllForType(tenantId, "LabourWelfareFund"),
    ]);
    const employeeIds = activeEmployees.map((e) => e.id);
    const states = await this.personalDetailRepository.findStatesForEmployeeIds(tenantId, employeeIds);
    const stateByEmployeeId = new Map(states.map((s) => [s.employeeId, s.currentState]));

    let employeeContribution = 0;
    let employerContribution = 0;
    for (const e of activeEmployees) {
      const slab = resolveStatutorySlab(slabs, stateByEmployeeId.get(e.id));
      employeeContribution += slab?.employeeAmount ?? settings.lwfEmployeeContribution;
      employerContribution += slab?.employerAmount ?? settings.lwfEmployerContribution;
    }
    employeeContribution = round2(employeeContribution);
    employerContribution = round2(employerContribution);
    return {
      activeEmployeeCount: activeEmployees.length,
      employeeContribution,
      employerContribution,
      totalLiability: round2(employeeContribution + employerContribution),
      frequencyMonths: settings.lwfFrequencyMonths,
    };
  }

  /** Payment of Bonus Act auto-eligibility: eligible when monthlyBasic is within the configured ceiling, bonus computed on wages capped at BONUS_WAGE_CEILING (or the ceiling itself if lower) per §12 — not the full basic. */
  async checkBonusEligibility() {
    const { tenantId } = this.requireAuthenticated();
    const [settings, activeEmployees] = await Promise.all([this.getSettings(), this.employeeRepository.findActive(tenantId)]);
    const compensations = await this.compensationRepository.findCurrentForEmployeeIds(
      tenantId,
      activeEmployees.map((e) => e.id),
    );
    const basicByEmployeeId = new Map(compensations.map((c) => [c.employeeId, c.monthlyBasic]));

    return activeEmployees
      .filter((e) => basicByEmployeeId.has(e.id))
      .map((e) => {
        const monthlyBasic = basicByEmployeeId.get(e.id) as number;
        const eligible = monthlyBasic <= settings.bonusEligibilityCeiling;
        const bonusWageBasis = Math.min(monthlyBasic, BONUS_WAGE_CEILING);
        const bonusAmount = eligible ? round2(bonusWageBasis * 12 * (settings.bonusPercent / 100)) : 0;
        return { employeeId: e.id, employeeCode: e.employeeCode, legalName: e.legalName, monthlyBasic, eligible, bonusAmount };
      });
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
