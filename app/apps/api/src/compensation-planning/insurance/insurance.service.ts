import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { DependentRepository } from "../../people/dependent/dependent.repository";
import { DocumentGenerationService } from "../../platform/document-generation/document-generation.service";
import { DocumentTemplateRepository } from "../../platform/document-generation/document-template.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import type { CreateInsuranceClaimDto } from "./dto/create-insurance-claim.dto";
import type { CreateInsurancePolicyDto } from "./dto/create-insurance-policy.dto";
import type { UpdateInsuranceClaimDto } from "./dto/update-insurance-claim.dto";
import { InsuranceRepository } from "./insurance.repository";
import { TpaProviderRepository } from "./tpa-provider.repository";

const ECARD_TEMPLATE_NAME = "Insurance E-Card";
const ECARD_BODY = `EMPLOYEE HEALTH / INSURANCE CARD

Employee: {{employeeName}} ({{employeeCode}})
Policy Type: {{policyType}}
Insurer: {{insurerName}}
Policy Number: {{policyNumber}}
Sum Insured: Rs. {{sumInsured}}
Enrolled Since: {{enrolledAt}}
Dependents Covered: {{dependentsListText}}

Generated: {{today}}
This is a system-generated reference card, not an insurer-issued physical card.`;

/**
 * "Benefits: Group insurance (GMC/GPA/GTL) + claims tracking" catalog gap
 * closure. Policy/enrollment management is admin-only (see controller's
 * @Roles guard); claims can be self-intimated by the affected employee, or
 * logged on their behalf by an admin — both list only their own tenant's
 * data (RLS), and a non-admin can only ever see their own claims.
 */
@Injectable()
export class InsuranceService {
  constructor(
    private readonly repository: InsuranceRepository,
    private readonly dependentRepository: DependentRepository,
    private readonly documentTemplates: DocumentTemplateRepository,
    private readonly documentGeneration: DocumentGenerationService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
    private readonly tpaRepository: TpaProviderRepository,
    private readonly employeeRepository: EmployeeRepository,
  ) {}

  async createPolicy(dto: CreateInsurancePolicyDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.createPolicy(tenantId, {
      policyType: dto.policyType,
      insurerName: dto.insurerName,
      policyNumber: dto.policyNumber,
      sumInsured: dto.sumInsured,
      effectiveFrom: new Date(dto.effectiveFrom),
      effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : undefined,
    });
  }

  async listPolicies() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllPolicies(tenantId);
  }

  async enroll(policyId: string, employeeId: string) {
    const { tenantId } = this.requireAuthenticated();
    const policy = await this.repository.findPolicyById(tenantId, policyId);
    if (!policy) {
      throw new NotFoundAppError("OBJ-INSURANCE-POLICY", "Insurance policy not found.");
    }
    await this.assertEmployeeInTenant(tenantId, employeeId);
    return this.repository.createEnrollment(tenantId, policyId, employeeId);
  }

  /** HR flags an employee as NOT covered by this policy; claims against it are then rejected. */
  async markNotCovered(policyId: string, employeeId: string) {
    const { tenantId } = this.requireAuthenticated();
    const policy = await this.repository.findPolicyById(tenantId, policyId);
    if (!policy) {
      throw new NotFoundAppError("OBJ-INSURANCE-POLICY", "Insurance policy not found.");
    }
    await this.assertEmployeeInTenant(tenantId, employeeId);
    return this.repository.setCoverage(tenantId, policyId, employeeId, "OptedOut");
  }

  async listEnrollmentsForPolicy(policyId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findEnrollmentsForPolicy(tenantId, policyId);
  }

  async listMyEnrollments() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findEnrollmentsForEmployee(tenantId, employee.id);
  }

  async fileMyClaim(dto: CreateInsuranceClaimDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const policy = await this.repository.findPolicyById(tenantId, dto.policyId);
    if (!policy) {
      throw new NotFoundAppError("OBJ-INSURANCE-POLICY", "Insurance policy not found.");
    }
    if (policy.sumInsured != null && dto.claimAmount > policy.sumInsured) {
      throw new ValidationAppError([
        { field: "claimAmount", code: "EXCEEDS_SUM_INSURED", message: `claimAmount cannot exceed the policy's sum insured (${policy.sumInsured}).` },
      ]);
    }
    // Product decision: HR records coverage; claims are filed separately. The only coverage rule enforced
    // here is that an explicit "not covered" flag (OptedOut) set by HR blocks the claim.
    const enrollment = await this.repository.findEnrollment(tenantId, dto.policyId, employee.id);
    if (enrollment && enrollment.status !== "Active") {
      throw new ValidationAppError([
        { field: "policyId", code: "NOT_COVERED", message: "You are not covered under this policy. Contact HR." },
      ]);
    }
    if (dto.tpaId && !(await this.tpaRepository.findById(tenantId, dto.tpaId))) {
      throw new ValidationAppError([{ field: "tpaId", code: "NOT_FOUND", message: "TPA provider not found." }]);
    }
    return this.repository.createClaim(tenantId, employee.id, {
      policyId: dto.policyId,
      claimAmount: dto.claimAmount,
      incidentDate: new Date(dto.incidentDate),
      description: dto.description,
      tpaId: dto.tpaId,
    });
  }

  async listMyClaims() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findClaimsForEmployee(tenantId, employee.id);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listAllClaims() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllClaims(tenantId);
  }

  async updateClaimStatus(id: string, dto: UpdateInsuranceClaimDto) {
    const { tenantId } = this.requireAuthenticated();
    const claim = await this.repository.findClaimById(tenantId, id);
    if (!claim) {
      throw new NotFoundAppError("OBJ-INSURANCE-CLAIM", "Insurance claim not found.");
    }
    if (dto.settledAmount != null && dto.settledAmount > claim.claimAmount) {
      throw new ValidationAppError([
        { field: "settledAmount", code: "EXCEEDS_CLAIM", message: "settledAmount cannot exceed the claimed amount." },
      ]);
    }
    return this.repository.updateClaimStatus(tenantId, id, { status: dto.status, settledAmount: dto.settledAmount });
  }

  /** "E-card / health-card generation" catalog gap closure — reuses the Document Generation engine exactly like Form16Service's bank-advice-letter precedent. Self-service only: an employee can generate their own card for their own enrollment. */
  async generateECard(enrollmentId: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const enrollment = await this.repository.findEnrollmentById(tenantId, enrollmentId);
    if (!enrollment || enrollment.employeeId !== employee.id) {
      throw new NotFoundAppError("OBJ-INSURANCE-ENROLLMENT", "Insurance enrollment not found.");
    }
    const dependents = await this.dependentRepository.findForEmployee(tenantId, employee.id);
    const dependentsListText = dependents.filter((d) => d.isDependent).map((d) => `${d.fullName} (${d.relationship})`).join(", ") || "None";

    const template = await this.getOrCreateEcardTemplate(tenantId);
    return this.documentGeneration.generate(employee.id, template.id, {
      policyType: enrollment.policy.policyType,
      insurerName: enrollment.policy.insurerName,
      policyNumber: enrollment.policy.policyNumber,
      sumInsured: enrollment.policy.sumInsured.toLocaleString("en-IN"),
      enrolledAt: enrollment.enrolledAt.toISOString().slice(0, 10),
      dependentsListText,
    });
  }

  private async getOrCreateEcardTemplate(tenantId: string) {
    const existing = await this.documentTemplates.findByName(tenantId, ECARD_TEMPLATE_NAME);
    if (existing) return existing;
    return this.documentTemplates.create(tenantId, {
      name: ECARD_TEMPLATE_NAME,
      category: "Other",
      bodyTemplate: ECARD_BODY,
    });
  }

  private async assertEmployeeInTenant(tenantId: string, employeeId: string): Promise<void> {
    if (!(await this.employeeRepository.findById(tenantId, employeeId))) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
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
