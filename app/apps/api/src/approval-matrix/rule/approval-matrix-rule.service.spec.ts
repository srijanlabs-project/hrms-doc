import type { AuditService } from "../../platform/audit/audit.service";
import type { RequestContextService } from "../../platform/context/request-context.service";
import type { ApprovalMatrixRuleRepository, RuleWithSteps } from "./approval-matrix-rule.repository";
import { ApprovalMatrixRuleService } from "./approval-matrix-rule.service";

const rule = (over: Partial<RuleWithSteps> = {}): RuleWithSteps =>
  ({
    id: "r1",
    tenantId: "t1",
    workflowType: "ExpenseApproval",
    matchScope: "Tenant",
    matchScopeId: null,
    minAmount: 0,
    maxAmount: 1000,
    status: "Active",
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    steps: [{ id: "s1", tenantId: "t1", ruleId: "r1", stepOrder: 1, stepType: "DirectManager", roleName: null, createdAt: new Date() }],
    ...over,
  }) as RuleWithSteps;

function make(pending = 0, existing: RuleWithSteps | null = rule()) {
  const repository = {
    findById: jest.fn().mockResolvedValue(existing),
    countPendingInstances: jest.fn().mockResolvedValue(pending),
    update: jest.fn().mockImplementation((_t: string, _id: string, data: object) => Promise.resolve({ ...rule(), ...data })),
    softDelete: jest.fn().mockResolvedValue(undefined),
    create: jest.fn().mockResolvedValue(rule()),
  } as unknown as jest.Mocked<ApprovalMatrixRuleRepository>;
  const audit = { record: jest.fn() } as unknown as jest.Mocked<AuditService>;
  const ctx = { tenantId: "t1", correlationId: "c" } as unknown as RequestContextService;
  return { service: new ApprovalMatrixRuleService(repository, ctx, audit), repository, audit };
}

describe("ApprovalMatrixRuleService update/remove", () => {
  it("updates scope and amount band and audits before/after", async () => {
    const { service, repository, audit } = make();
    await service.update("r1", { maxAmount: 5000, status: "Archived" });
    expect(repository.update).toHaveBeenCalledWith("t1", "r1", { maxAmount: 5000, status: "Archived" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ entityType: "ApprovalMatrixRule", action: "Updated" }));
  });

  it("replaces steps when nothing is in flight, but refuses with 409 when requests are mid-approval", async () => {
    const steps = [{ stepOrder: 1, stepType: "Role" as const, roleName: "hr_ops" }];
    await expect(make(0).service.update("r1", { steps })).resolves.toBeDefined();
    await expect(make(3).service.update("r1", { steps })).rejects.toMatchObject({ httpStatus: 409 });
    // Non-step edits remain allowed while requests are in flight.
    await expect(make(3).service.update("r1", { status: "Archived" })).resolves.toBeDefined();
  });

  it("validates the merged rule: scope needs an id, max must exceed min, Role steps need a role, step orders are unique", async () => {
    const { service } = make();
    await expect(service.update("r1", { matchScope: "Grade" })).rejects.toThrow(/invalid/i);
    await expect(service.update("r1", { minAmount: 2000 })).rejects.toThrow(/invalid/i);
    await expect(service.update("r1", { steps: [{ stepOrder: 1, stepType: "Role" }] })).rejects.toThrow(/invalid/i);
    await expect(
      service.update("r1", { steps: [{ stepOrder: 1, stepType: "DirectManager" }, { stepOrder: 1, stepType: "SkipLevelManager" }] }),
    ).rejects.toThrow(/invalid/i);
  });

  it("switching a rule back to Tenant scope clears matchScopeId; leave rules never keep amount bands", async () => {
    const grade = rule({ matchScope: "Grade", matchScopeId: "11111111-1111-1111-1111-111111111111", minAmount: null, maxAmount: null });
    const a = make(0, grade);
    await a.service.update("r1", { matchScope: "Tenant" });
    expect(a.repository.update).toHaveBeenCalledWith("t1", "r1", { matchScope: "Tenant", matchScopeId: null });
    const leave = make(0, rule({ workflowType: "LeaveApproval", minAmount: null, maxAmount: null }));
    await leave.service.update("r1", { minAmount: 10 });
    expect(leave.repository.update).toHaveBeenCalledWith("t1", "r1", { minAmount: null });
  });

  it("soft-deletes an idle rule and audits; refuses with 409 while requests are mid-approval; 404 when unknown", async () => {
    const ok = make(0);
    await expect(ok.service.remove("r1")).resolves.toEqual({ deleted: true });
    expect(ok.repository.softDelete).toHaveBeenCalledWith("t1", "r1");
    expect(ok.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "Deleted" }));
    const busy = make(2);
    await expect(busy.service.remove("r1")).rejects.toMatchObject({ httpStatus: 409 });
    expect(busy.repository.softDelete).not.toHaveBeenCalled();
    await expect(make(0, null).service.remove("r1")).rejects.toThrow(/not found/i);
  });
});
