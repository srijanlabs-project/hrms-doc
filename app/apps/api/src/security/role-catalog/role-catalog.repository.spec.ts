import type { PrismaService } from "../../platform/prisma/prisma.service";
import { RoleCatalogRepository } from "./role-catalog.repository";

/**
 * hasPermission() backs @RequiresPermission(). Semantics under test (unchanged since leave.approve /
 * payroll.run.approve): fails OPEN while the tenant has never defined the code, fails CLOSED once it
 * is defined but no caller role is linked to it. Exercised on a newly governed code.
 */
const CODE = "salary.revision.approve";

function makeRepo(opts: { permissionDefined: boolean; linkedRoleCodes: string[] }) {
  const tx = {
    permissionDefinition: { findFirst: jest.fn().mockResolvedValue(opts.permissionDefined ? { id: "p1", code: CODE } : null) },
    roleDefinitionPermission: {
      findFirst: jest.fn().mockImplementation(({ where }: { where: { role: { code: { in: string[] } } } }) =>
        Promise.resolve(where.role.code.in.some((c) => opts.linkedRoleCodes.includes(c)) ? { id: "link" } : null),
      ),
    },
  };
  const prisma = { withTenant: (_t: string, fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaService;
  return { repo: new RoleCatalogRepository(prisma), tx };
}

describe("RoleCatalogRepository.hasPermission (new enforced code)", () => {
  it("fails OPEN when the tenant has never defined the code — nobody is newly blocked", async () => {
    const { repo, tx } = makeRepo({ permissionDefined: false, linkedRoleCodes: [] });
    await expect(repo.hasPermission("t1", ["hr_ops"], CODE)).resolves.toBe(true);
    expect(tx.roleDefinitionPermission.findFirst).not.toHaveBeenCalled();
  });

  it("fails CLOSED once the code is defined but none of the caller's roles is linked to it (even org_admin)", async () => {
    const { repo } = makeRepo({ permissionDefined: true, linkedRoleCodes: ["finance_approver"] });
    await expect(repo.hasPermission("t1", ["org_admin"], CODE)).resolves.toBe(false);
    await expect(repo.hasPermission("t1", [], CODE)).resolves.toBe(false);
  });

  it("allows a caller holding a custom role that is linked to the defined code", async () => {
    const { repo } = makeRepo({ permissionDefined: true, linkedRoleCodes: ["finance_approver"] });
    await expect(repo.hasPermission("t1", ["employee", "finance_approver"], CODE)).resolves.toBe(true);
  });
});
