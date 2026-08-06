import { BadRequestException, Injectable } from "@nestjs/common";
import { GradeRepository } from "../../org/grade/grade.repository";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CompensationService } from "./compensation.service";
import { CtcComponentDefinitionRepository } from "./ctc-component-definition.repository";
import { resolveCtcStructureTemplate, type ResolvedComponent } from "./ctc-structure-resolver";
import { CtcStructureTemplateRepository, type TemplateWithComponents } from "./ctc-structure-template.repository";
import type { ApplyCtcStructureTemplateDto } from "./dto/apply-ctc-structure-template.dto";
import type { CreateCtcStructureTemplateDto } from "./dto/create-ctc-structure-template.dto";

export type { ResolvedComponent };

/**
 * Reusable, per-Grade CTC structure — resolves a target monthlyCtc into a
 * component breakdown, then hands off to CompensationService.setCtcStructure
 * (this service never touches EmployeeCompensation directly). Companion to
 * CTC structuring itself: that phase lets an admin enter one employee's
 * breakdown by hand; this phase lets an admin define the rule once per grade
 * and apply it to any employee in that grade going forward.
 */
@Injectable()
export class CtcStructureTemplateService {
  constructor(
    private readonly repository: CtcStructureTemplateRepository,
    private readonly componentDefinitionRepository: CtcComponentDefinitionRepository,
    private readonly gradeRepository: GradeRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly compensationService: CompensationService,
    private readonly requestContext: RequestContextService,
  ) {}

  async createOrReplace(dto: CreateCtcStructureTemplateDto) {
    const { tenantId } = this.requireAuthenticated();

    const grade = await this.gradeRepository.findById(tenantId, dto.gradeId);
    if (!grade) {
      throw new ValidationAppError([{ field: "gradeId", code: "NOT_FOUND", message: "Grade not found." }]);
    }

    const definitions = await this.componentDefinitionRepository.findByIds(
      tenantId,
      dto.components.map((c) => c.componentDefinitionId),
    );
    if (definitions.length !== dto.components.length) {
      throw new ValidationAppError([
        { field: "components", code: "NOT_FOUND", message: "One or more CTC component definitions were not found." },
      ]);
    }
    const definitionById = new Map(definitions.map((d) => [d.id, d]));

    const basicRows = dto.components.filter((c) => definitionById.get(c.componentDefinitionId)?.code === "BASIC");
    if (basicRows.length !== 1) {
      throw new BadRequestException("A template must have exactly one BASIC component.");
    }
    if (basicRows[0].basis !== "PercentOfCTC" && basicRows[0].basis !== "FlatAmount") {
      throw new BadRequestException("The BASIC component must use PercentOfCTC or FlatAmount.");
    }
    const balancingRows = dto.components.filter((c) => c.basis === "Balancing");
    if (balancingRows.length > 1) {
      throw new BadRequestException("A template may have at most one Balancing component.");
    }

    return this.repository.createOrReplace(tenantId, {
      gradeId: dto.gradeId,
      name: dto.name,
      components: dto.components.map((c) => ({ ...c, value: c.value ?? 0 })),
    });
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.list(tenantId);
  }

  async findByGrade(gradeId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findByGrade(tenantId, gradeId);
  }

  /** Thin wrapper around the pure resolveCtcStructureTemplate() — see ctc-structure-resolver.ts for the algorithm and its unit tests. */
  resolve(template: TemplateWithComponents, targetMonthlyCtc: number): ResolvedComponent[] {
    return resolveCtcStructureTemplate(
      template.components.map((c) => ({
        componentDefinitionId: c.componentDefinitionId,
        code: c.componentDefinition.code,
        basis: c.basis,
        value: c.value,
      })),
      targetMonthlyCtc,
    );
  }

  /** Resolves the employee's grade template against monthlyCtc, then applies it via the existing setCtcStructure — all validation/grade-band-check/effective-dating logic lives there, this only produces the components array. */
  async applyToEmployee(dto: ApplyCtcStructureTemplateDto) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, dto.employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    if (!employee.gradeId) {
      throw new BadRequestException("Employee has no Grade assigned — cannot apply a grade template.");
    }

    const template = await this.repository.findByGrade(tenantId, employee.gradeId);
    if (!template) {
      throw new NotFoundAppError("OBJ-CTC-STRUCTURE-TEMPLATE", "No CTC structure template is defined for this employee's grade.");
    }

    const components = this.resolve(template, dto.monthlyCtc);

    const result = await this.compensationService.setCtcStructure({
      employeeId: dto.employeeId,
      monthlyCtc: dto.monthlyCtc,
      components,
      effectiveFrom: dto.effectiveFrom,
    });

    return { ...result, templateId: template.id, templateName: template.name };
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
