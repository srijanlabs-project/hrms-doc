import { BadRequestException, Injectable } from "@nestjs/common";
import { computePf, computeEsic, round2 } from "../calc/payroll-calculator";
import { GradeRepository } from "../../org/grade/grade.repository";
import { checkGradeBand } from "../../people/salary-revision/grade-band-check";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CompensationRepository } from "./compensation.repository";
import { CtcComponentDefinitionRepository } from "./ctc-component-definition.repository";
import type { SetCompensationDto } from "./dto/set-compensation.dto";
import type { SetCtcStructureDto } from "./dto/set-ctc-structure.dto";

/** Components summing outside this fraction of the target monthlyCtc trigger a warning (not a block) — employer PF/ESIC aren't part of `components`, so this is a soft sanity check, not exact reconciliation. */
const CTC_VARIANCE_WARN_THRESHOLD = 0.02;

@Injectable()
export class CompensationService {
  constructor(
    private readonly repository: CompensationRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly gradeRepository: GradeRepository,
    private readonly ctcComponentDefinitionRepository: CtcComponentDefinitionRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async set(dto: SetCompensationDto) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, dto.employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }

    const revised = await this.repository.revise(tenantId, dto.employeeId, {
      monthlyBasic: dto.monthlyBasic,
      effectiveFrom: new Date(dto.effectiveFrom),
    });

    const grade = employee.gradeId ? await this.gradeRepository.findById(tenantId, employee.gradeId) : null;
    const gradeBandCheck = checkGradeBand(dto.monthlyBasic, grade);
    return { ...revised, gradeBandCheck };
  }

  /**
   * Direct-set CTC structuring, additive alongside set() (which stays for
   * employees not using a real CTC structure). Not routed through the
   * salary-revision propose->approve->apply workflow in this phase — that
   * state machine is hard-typed around a single monthlyBasic scalar delta
   * and reworking it for a full component breakdown is separate scope.
   */
  async setCtcStructure(dto: SetCtcStructureDto) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, dto.employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }

    const definitions = await this.ctcComponentDefinitionRepository.findByIds(
      tenantId,
      dto.components.map((c) => c.componentDefinitionId),
    );
    if (definitions.length !== dto.components.length) {
      throw new ValidationAppError([
        { field: "components", code: "NOT_FOUND", message: "One or more CTC component definitions were not found." },
      ]);
    }
    const definitionById = new Map(definitions.map((d) => [d.id, d]));
    const basicEntry = dto.components.find((c) => definitionById.get(c.componentDefinitionId)?.code === "BASIC");
    if (!basicEntry) {
      throw new BadRequestException("A BASIC component is required to set a CTC structure.");
    }

    const sumComponents = dto.components.reduce((sum, c) => sum + c.amount, 0);
    const variance = Math.abs(sumComponents - dto.monthlyCtc) / dto.monthlyCtc;
    const warning =
      variance > CTC_VARIANCE_WARN_THRESHOLD
        ? `Components sum to ₹${sumComponents.toFixed(2)}, target CTC is ₹${dto.monthlyCtc}.`
        : undefined;

    const grade = employee.gradeId ? await this.gradeRepository.findById(tenantId, employee.gradeId) : null;
    const gradeBandCheck = checkGradeBand(basicEntry.amount, grade);

    const revised = await this.repository.reviseWithComponents(tenantId, dto.employeeId, {
      monthlyBasic: basicEntry.amount,
      monthlyCtc: dto.monthlyCtc,
      effectiveFrom: new Date(dto.effectiveFrom),
      components: dto.components,
    });

    return { ...revised, gradeBandCheck, warning };
  }

  /**
   * Read-only CTC breakdown for admin review / offer-letter-style display.
   * Employer-cost lines (PF, ESIC) are computed here from the current Basic/
   * Gross, not stored — they're already derivable from the same calculator
   * functions the payroll run uses.
   */
  async ctcBreakdown(employeeId: string) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }

    const compensation = await this.repository.findCurrentWithComponents(tenantId, employeeId);
    if (!compensation) {
      throw new NotFoundAppError("OBJ-COMPENSATION", "No current compensation found for this employee.");
    }

    const earningComponents = compensation.components.map((c) => ({
      code: c.componentDefinition.code,
      name: c.componentDefinition.name,
      amount: c.amount,
    }));
    const grossEarnings = earningComponents.reduce((sum, c) => sum + c.amount, 0) || compensation.monthlyBasic;
    const employerPf = computePf(compensation.monthlyBasic).employer;
    const employerEsic = computeEsic(grossEarnings).employer;
    const totalCtc = round2(grossEarnings + employerPf + employerEsic);

    return {
      employeeId,
      monthlyCtc: compensation.monthlyCtc,
      earningComponents,
      grossEarnings: round2(grossEarnings),
      employerPf,
      employerEsic,
      totalCtc,
    };
  }

  async history(employeeId: string) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }

    return this.repository.findHistory(tenantId, employeeId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
