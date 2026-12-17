import type { AuditService } from "../../platform/audit/audit.service";
import type { RequestContextService } from "../../platform/context/request-context.service";
import { UserAccessService } from "./user-access.service";
import type { UserAccessRepository } from "./user-access.repository";

const defs = [
  { code: "sales_lead", name: "Sales Lead", permissions: [{ code: "leave.approve", category: "Leave" }] },
  { code: "finance_admin", name: "Finance Admin", permissions: [{ code: "backup.restore", category: "Operations" }] },
];

function make(actorRoles: string[], target = { id: "target", roles: ["employee"], status: "Active" }) {
  const repository = {
    findUserForRoleChange: jest.fn().mockResolvedValue(target),
    findRoleDefinitions: jest.fn().mockImplementation((_t: string, codes: string[]) => Promise.resolve(defs.filter((d) => codes.includes(d.code)))),
    findAllRoleDefinitions: jest.fn().mockResolvedValue(defs.map((d) => ({ ...d, description: null }))),
    countActiveOrgAdmins: jest.fn().mockResolvedValue(0),
    updateRoles: jest.fn().mockResolvedValue(1),
  } as unknown as jest.Mocked<UserAccessRepository>;
  const ctx = { tenantId: "t1", userId: "actor", roles: actorRoles } as unknown as RequestContextService;
  const audit = { record: jest.fn() } as unknown as AuditService;
  return { service: new UserAccessService(repository, ctx, audit), repository };
}

describe("UserAccessService custom roles", () => {
  it("assigns a custom role defined in the catalog alongside built-ins", async () => {
    const { service, repository } = make(["hr_ops"]);
    await expect(service.updateRoles("target", ["employee", "sales_lead"])).resolves.toEqual({ id: "target", roles: ["employee", "sales_lead"] });
    expect(repository.updateRoles).toHaveBeenCalledWith("t1", "target", ["employee", "sales_lead"]);
  });

  it("rejects a role that is neither built-in nor defined in the catalog", async () => {
    const { service, repository } = make(["org_admin"]);
    await expect(service.updateRoles("target", ["ghost_role"])).rejects.toThrow(/invalid/i);
    expect(repository.updateRoles).not.toHaveBeenCalled();
  });

  it("rejects a case-variant of a built-in role defined as a custom role", async () => {
    const { service } = make(["org_admin"]);
    (service as unknown as { repository: jest.Mocked<UserAccessRepository> }).repository.findRoleDefinitions.mockResolvedValue([
      { code: "ORG_ADMIN", name: "x", permissions: [] },
    ]);
    await expect(service.updateRoles("target", ["ORG_ADMIN"])).rejects.toThrow();
  });

  it("treats a custom role linked to admin-tier permissions as admin tier: hr_ops blocked, org_admin allowed", async () => {
    await expect(make(["hr_ops"]).service.updateRoles("target", ["finance_admin"])).rejects.toThrow(/org admin/i);
    await expect(make(["org_admin"]).service.updateRoles("target", ["finance_admin"])).resolves.toBeDefined();
  });

  it("hr_ops cannot touch a user who already holds an admin-tier custom role", async () => {
    const { service } = make(["hr_ops"], { id: "target", roles: ["finance_admin"], status: "Active" });
    await expect(service.updateRoles("target", ["employee"])).rejects.toThrow(/org admin/i);
  });

  it("still protects the last active org_admin and blocks self-edits", async () => {
    const { service } = make(["org_admin"], { id: "target", roles: ["org_admin"], status: "Active" });
    await expect(service.updateRoles("target", ["sales_lead"])).rejects.toMatchObject({ httpStatus: 409 });
    await expect(service.updateRoles("actor", ["employee"])).rejects.toThrow(/own roles/i);
  });

  it("lists built-ins plus custom roles flagged by admin tier", async () => {
    const { service } = make(["org_admin"]);
    const roles = await service.listAssignableRoles();
    expect(roles.map((r) => r.code)).toEqual(["employee", "manager", "hr_ops", "org_admin", "sales_lead", "finance_admin"]);
    expect(roles.find((r) => r.code === "finance_admin")).toMatchObject({ builtIn: false, adminTier: true });
    expect(roles.find((r) => r.code === "sales_lead")).toMatchObject({ builtIn: false, adminTier: false });
  });
});
