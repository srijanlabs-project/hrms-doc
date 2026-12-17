import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { RequestContextService } from "../../platform/context/request-context.service";
import { PayComponentRepository } from "../../payroll/pay-component/pay-component.repository";
import { BenefitsEnrollmentWindowRepository } from "./benefits-enrollment-window.repository";
import { BenefitsRepository, type EnrollmentWithPlan } from "./benefits.repository";
import type { CreateBenefitPlanDto } from "./dto/create-plan.dto";
import type { CreateEnrollmentWindowDto } from "./dto/create-enrollment-window.dto";
import type { CreateLifeEventDto } from "./dto/create-life-event.dto";
import type { EnrollBenefitDto } from "./dto/enroll.dto";
import { LifeEventRepository } from "./life-event.repository";

const ADMIN_ROLE_NAMES = ["org_admin", "hr_ops"];

/** Pure: a life event cannot be in the future; non-HR may only record events from the last 30 days. */
export function validateLifeEventDate(eventDate: Date, now: Date, isHr: boolean) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (Number.isNaN(eventDate.getTime())) {
    errors.push({ field: "eventDate", code: "INVALID_DATE", message: "eventDate is not a valid date." });
    return errors;
  }
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  if (eventDate >= endOfToday) {
    errors.push({ field: "eventDate", code: "FUTURE_DATE", message: "A life event cannot be dated in the future." });
  }
  const oldest = new Date(now.getTime() - 30 * 86_400_000);
  if (!isHr && eventDate < new Date(Date.UTC(oldest.getUTCFullYear(), oldest.getUTCMonth(), oldest.getUTCDate()))) {
    errors.push({ field: "eventDate", code: "TOO_OLD", message: "Life events older than 30 days must be recorded by HR." });
  }
  return errors;
}

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-BENEFIT-001",
    code: "BENEFIT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-BENEFIT-ENROLLMENT",
    details: { currentState },
  });
}

/**
 * v1 slice of 04-benefits-administration.md + 05-flexible-benefits.md,
 * built as one vertical: standard plans (Insurance/Retirement/Wellness)
 * carry a fixed employee/employer cost; FlexAllowance plans let an employee
 * allocate an annual amount up to a per-plan cap and a tenant-wide basket
 * cap. Enrolling creates a real PayComponent + EmployeePayComponent
 * assignment (reusing the Payroll engine from E09) so elections genuinely
 * affect the next payroll run — no separate deduction/allowance mechanism.
 * No dependents, life events, vendor batches, or proof/reimbursement
 * tracking — no real vendor integration point exists in this environment.
 */
@Injectable()
export class BenefitsService {
  constructor(
    private readonly repository: BenefitsRepository,
    private readonly payComponentRepository: PayComponentRepository,
    private readonly windowRepository: BenefitsEnrollmentWindowRepository,
    private readonly lifeEventRepository: LifeEventRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
    private readonly authRepository: AuthRepository,
  ) {}

  async createPlan(dto: CreateBenefitPlanDto) {
    const { tenantId } = this.requireAuthenticated();
    try {
      return await this.repository.createPlan(tenantId, dto);
    } catch {
      throw new ValidationAppError([
        { field: "code", code: "DUPLICATE", message: `A benefit plan with code "${dto.code}" already exists.` },
      ]);
    }
  }

  async listActivePlans() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.listActivePlans(tenantId);
  }

  async listAllPlans() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.listAllPlans(tenantId);
  }

  async setFlexBasket(annualAmount: number) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.upsertFlexBasketPolicy(tenantId, annualAmount);
  }

  async getFlexBasketStatus() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const policy = await this.repository.getFlexBasketPolicy(tenantId);
    const allocations = await this.repository.findActiveFlexAllocations(tenantId, employee.id);
    const allocated = allocations.reduce((sum, a) => sum + (a.allocatedAmount ?? 0), 0);
    return {
      annualAmount: policy?.annualAmount ?? null,
      allocated,
      remaining: policy ? policy.annualAmount - allocated : null,
    };
  }

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findForEmployee(tenantId, employee.id);
  }

  async listAllEnrollments(status?: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.listAllEnrollments(tenantId, status);
  }

  async createWindow(dto: CreateEnrollmentWindowDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.windowRepository.create(tenantId, { name: dto.name, opensAt: new Date(dto.opensAt), closesAt: new Date(dto.closesAt) });
  }

  async listWindows() {
    const { tenantId } = this.requireAuthenticated();
    return this.windowRepository.findAll(tenantId);
  }

  /** "Life-event-triggered dependent addition window" catalog gap closure — opens a 30-day off-cycle enrollment window for this employee. */
  async recordLifeEvent(dto: CreateLifeEventDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const { userId } = this.requireAuthenticated();
    const eventDate = new Date(dto.eventDate);
    const user = await this.authRepository.findUserById(tenantId, userId);
    const isHr = !!user?.roles.some((r) => ADMIN_ROLE_NAMES.includes(r));
    const dateErrors = validateLifeEventDate(eventDate, new Date(), isHr);
    if (dateErrors.length > 0) {
      throw new ValidationAppError(dateErrors);
    }
    const windowClosesAt = new Date(eventDate);
    windowClosesAt.setUTCDate(windowClosesAt.getUTCDate() + 30);
    // Recorded UNVERIFIED: it opens no enrollment window until HR verifies it (verifyLifeEvent).
    return this.lifeEventRepository.create(tenantId, employee.id, { eventType: dto.eventType, eventDate, windowClosesAt });
  }

  /** HR/admin only — see controller's @Roles guard. Nobody verifies their own life event. */
  async listPendingLifeEvents() {
    const { tenantId } = this.requireAuthenticated();
    return this.lifeEventRepository.findPendingVerification(tenantId);
  }

  async verifyLifeEvent(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const event = await this.lifeEventRepository.findById(tenantId, id);
    if (!event) {
      throw new NotFoundAppError("OBJ-LIFE-EVENT", "Life event not found.");
    }
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, event.employeeId);
    const count = await this.lifeEventRepository.verify(tenantId, id, userId);
    if (count === 0) {
      throw stateConflict("This life event is already verified.", "Verified");
    }
    return this.lifeEventRepository.findById(tenantId, id);
  }

  async listMyLifeEvents() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.lifeEventRepository.findForEmployee(tenantId, employee.id);
  }

  /** No BenefitsEnrollmentWindow configured (every tenant today) = unrestricted, unchanged. Once configured, self-service enroll/waive requires today to fall inside an Active window OR the employee to have an open LifeEvent. */
  private async assertEnrollmentAllowed(tenantId: string, employeeId: string): Promise<void> {
    const windowCount = await this.windowRepository.countAll(tenantId);
    if (windowCount === 0) return;
    const openWindow = await this.windowRepository.findOpenNow(tenantId);
    if (openWindow) return;
    const openLifeEvent = await this.lifeEventRepository.findOpenForEmployee(tenantId, employeeId);
    if (openLifeEvent) return;
    throw new ValidationAppError([
      { field: "benefitPlanId", code: "ENROLLMENT_WINDOW_CLOSED", message: "There is no open enrollment window right now." },
    ]);
  }

  async enroll(dto: EnrollBenefitDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    await this.assertEnrollmentAllowed(tenantId, employee.id);
    const plan = await this.repository.findPlanById(tenantId, dto.benefitPlanId);
    if (!plan || !plan.isActive) {
      throw new NotFoundAppError("OBJ-BENEFIT-PLAN", "Benefit plan not found or inactive.");
    }

    const isFlex = plan.category === "FlexAllowance";
    if (isFlex) {
      await this.validateFlexAllocation(tenantId, employee.id, plan, dto.allocatedAmount);
    }

    const existing = await this.repository.findEnrollment(tenantId, employee.id, dto.benefitPlanId);
    if (existing && existing.status === "Enrolled") {
      throw stateConflict("You are already enrolled in this plan.", existing.status);
    }
    if (existing && existing.status === "Terminated") {
      // Terminated by HR — only HR can reinstate (see reinstate()), never the employee.
      throw stateConflict("This enrollment was terminated by HR; ask HR to reinstate it.", existing.status);
    }

    const monthlyAmount = isFlex ? (dto.allocatedAmount ?? 0) / 12 : plan.employeeCost;
    const payComponent = await this.ensurePayComponent(tenantId, plan.id, plan.code, plan.name, isFlex);
    await this.payComponentRepository.assign(tenantId, {
      employeeId: employee.id,
      payComponentId: payComponent.id,
      value: monthlyAmount,
    });

    const effectiveDate = new Date(dto.effectiveDate);
    if (existing) {
      return this.repository.updateEnrollment(tenantId, existing.id, {
        status: "Enrolled",
        effectiveDate,
        allocatedAmount: isFlex ? dto.allocatedAmount : undefined,
        waiverReason: null,
        terminatedAt: null,
      });
    }
    return this.repository.createEnrollment(tenantId, {
      employeeId: employee.id,
      benefitPlanId: dto.benefitPlanId,
      effectiveDate,
      allocatedAmount: isFlex ? dto.allocatedAmount : undefined,
    });
  }

  async waive(id: string, reason: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    await this.assertEnrollmentAllowed(tenantId, employee.id);
    const enrollment = await this.findOwnedOrThrow(tenantId, employee.id, id);
    if (enrollment.status !== "Enrolled") {
      throw stateConflict(`This enrollment is already ${enrollment.status.toLowerCase()}.`, enrollment.status);
    }
    const payComponentCode = `BEN-${enrollment.benefitPlan.code}`;
    const payComponent = await this.payComponentRepository.findComponentByCode(tenantId, payComponentCode);
    if (payComponent) {
      await this.payComponentRepository.setActive(tenantId, employee.id, payComponent.id, false);
    }
    return this.repository.updateEnrollment(tenantId, id, { status: "Waived", waiverReason: reason });
  }

  async terminate(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const enrollment = await this.repository.findEnrollmentById(tenantId, id);
    if (!enrollment) {
      throw new NotFoundAppError("OBJ-BENEFIT-ENROLLMENT", "Enrollment not found.");
    }
    if (enrollment.status !== "Enrolled") {
      throw stateConflict(`This enrollment is already ${enrollment.status.toLowerCase()}.`, enrollment.status);
    }
    const payComponentCode = `BEN-${enrollment.benefitPlan.code}`;
    const payComponent = await this.payComponentRepository.findComponentByCode(tenantId, payComponentCode);
    if (payComponent) {
      await this.payComponentRepository.setActive(tenantId, enrollment.employeeId, payComponent.id, false);
    }
    return this.repository.updateEnrollment(tenantId, id, { status: "Terminated", terminatedAt: new Date() });
  }

  /** HR/admin only: reinstate an HR-terminated enrollment. Not for your own enrollment (SoD). */
  async reinstate(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const enrollment = await this.repository.findEnrollmentById(tenantId, id);
    if (!enrollment) {
      throw new NotFoundAppError("OBJ-BENEFIT-ENROLLMENT", "Enrollment not found.");
    }
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, enrollment.employeeId);
    if (enrollment.status !== "Terminated") {
      throw stateConflict("Only a terminated enrollment can be reinstated.", enrollment.status);
    }
    const payComponent = await this.payComponentRepository.findComponentByCode(tenantId, `BEN-${enrollment.benefitPlan.code}`);
    if (payComponent) {
      await this.payComponentRepository.setActive(tenantId, enrollment.employeeId, payComponent.id, true);
    }
    return this.repository.updateEnrollment(tenantId, id, { status: "Enrolled", terminatedAt: null });
  }

  private async validateFlexAllocation(
    tenantId: string,
    employeeId: string,
    plan: { id: string; maxAnnualAllocation: number | null },
    allocatedAmount: number | undefined,
  ) {
    if (allocatedAmount == null) {
      throw new ValidationAppError([
        { field: "allocatedAmount", code: "REQUIRED", message: "An allocation amount is required for flex allowance plans." },
      ]);
    }
    if (!(allocatedAmount > 0) || !Number.isFinite(allocatedAmount)) {
      throw new ValidationAppError([
        { field: "allocatedAmount", code: "INVALID", message: "allocatedAmount must be a positive number." },
      ]);
    }
    if (plan.maxAnnualAllocation != null && allocatedAmount > plan.maxAnnualAllocation) {
      throw new ValidationAppError([
        {
          field: "allocatedAmount",
          code: "EXCEEDS_MAX",
          message: `This plan allows a maximum annual allocation of ${plan.maxAnnualAllocation}.`,
        },
      ]);
    }
    const policy = await this.repository.getFlexBasketPolicy(tenantId);
    if (plan.maxAnnualAllocation == null && !policy) {
      // Nothing caps this self-service amount (no per-plan max, no tenant basket) — an employee could award
      // themselves an arbitrary allowance, so refuse until HR configures a cap.
      throw new ValidationAppError([
        {
          field: "allocatedAmount",
          code: "NO_ALLOCATION_CAP",
          message: "This flex plan has no allocation cap configured; ask HR to set a plan maximum or a flex basket before enrolling.",
        },
      ]);
    }
    if (!policy) return;
    const existingAllocations = await this.repository.findActiveFlexAllocations(tenantId, employeeId, undefined);
    const otherTotal = existingAllocations
      .filter((a) => a.benefitPlanId !== plan.id)
      .reduce((sum, a) => sum + (a.allocatedAmount ?? 0), 0);
    if (otherTotal + allocatedAmount > policy.annualAmount) {
      throw new ValidationAppError([
        {
          field: "allocatedAmount",
          code: "EXCEEDS_BASKET",
          message: `This allocation would exceed your annual flex basket of ${policy.annualAmount} (${otherTotal} already allocated).`,
        },
      ]);
    }
  }

  private async ensurePayComponent(tenantId: string, planId: string, code: string, name: string, isFlex: boolean) {
    const componentCode = `BEN-${code}`;
    const existing = await this.payComponentRepository.findComponentByCode(tenantId, componentCode);
    if (existing) return existing;
    return this.payComponentRepository.createComponent(tenantId, {
      code: componentCode,
      name: `Benefit: ${name}`,
      type: isFlex ? "Earning" : "Deduction",
      calculationMethod: "FixedAmount",
      defaultValue: 0,
      isActive: true,
    });
  }

  private async findOwnedOrThrow(tenantId: string, employeeId: string, id: string): Promise<EnrollmentWithPlan> {
    const enrollment = await this.repository.findEnrollmentById(tenantId, id);
    if (!enrollment || enrollment.employeeId !== employeeId) {
      throw new NotFoundAppError("OBJ-BENEFIT-ENROLLMENT", "Enrollment not found.");
    }
    return enrollment;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
