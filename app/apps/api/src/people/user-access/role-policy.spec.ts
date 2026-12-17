import { assertCanChangeRoles, assertCanGrantRolesAtProvisioning, assertNotLastOrgAdmin, holdsPrivilegedRole, removesOrgAdmin } from "./role-policy";

const base = { actorUserId: "actor", targetUserId: "target", currentRoles: ["employee"], newRoles: ["employee", "manager"] };

describe("role governance policy", () => {
  it("lets hr_ops manage non-admin roles of another user", () => {
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["hr_ops"] })).not.toThrow();
  });

  it("blocks hr_ops from granting org_admin or hr_ops", () => {
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["hr_ops"], newRoles: ["org_admin"] })).toThrow(/org admin/i);
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["hr_ops"], newRoles: ["hr_ops"] })).toThrow();
  });

  it("blocks hr_ops from touching a user who already holds an admin-tier role", () => {
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["hr_ops"], currentRoles: ["org_admin"], newRoles: ["employee"] })).toThrow();
  });

  it("lets org_admin assign admin-tier roles to someone else", () => {
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["org_admin"], newRoles: ["org_admin"] })).not.toThrow();
  });

  it("never lets anyone change their own roles, even org_admin", () => {
    expect(() => assertCanChangeRoles({ ...base, actorRoles: ["org_admin"], targetUserId: "actor" })).toThrow(/own roles/i);
  });

  it("restricts provisioning logins with admin-tier roles to org_admin", () => {
    expect(() => assertCanGrantRolesAtProvisioning(["hr_ops"], ["employee"])).not.toThrow();
    expect(() => assertCanGrantRolesAtProvisioning(["hr_ops"], ["org_admin"])).toThrow();
    expect(() => assertCanGrantRolesAtProvisioning(["org_admin"], ["hr_ops", "org_admin"])).not.toThrow();
  });

  it("detects org_admin removal and enforces the last-admin invariant with a 409", () => {
    expect(removesOrgAdmin(["org_admin"], ["employee"])).toBe(true);
    expect(removesOrgAdmin(["org_admin"], ["org_admin", "manager"])).toBe(false);
    expect(() => assertNotLastOrgAdmin(1)).not.toThrow();
    try {
      assertNotLastOrgAdmin(0);
      throw new Error("should have thrown");
    } catch (e) {
      expect((e as { httpStatus?: number }).httpStatus).toBe(409);
    }
  });

  it("classifies admin-tier roles", () => {
    expect(holdsPrivilegedRole(["manager", "hr_ops"])).toBe(true);
    expect(holdsPrivilegedRole(["employee", "manager"])).toBe(false);
  });
});
