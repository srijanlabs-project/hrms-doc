import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { ForbiddenAppError } from "../../platform/errors/errors";
import type { RequestContextService } from "../../platform/context/request-context.service";
import type { RoleCatalogRepository } from "../../security/role-catalog/role-catalog.repository";
import { RolesGuard } from "./roles.guard";

function makeContext(): ExecutionContext {
  return { getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext;
}

function makeGuard(opts: {
  roles: string[];
  requiredRoles?: string[];
  requiredPermission?: string;
  tenantId?: string;
  hasPermission?: boolean;
}) {
  const reflector = {
    getAllAndOverride: jest
      .fn()
      .mockReturnValueOnce(opts.requiredRoles)
      .mockReturnValueOnce(opts.requiredPermission),
  } as unknown as Reflector;
  const requestContext = {
    roles: opts.roles,
    tenantId: opts.tenantId,
    correlationId: "corr-1",
  } as unknown as RequestContextService;
  const roleCatalogRepository = {
    hasPermission: jest.fn().mockResolvedValue(opts.hasPermission ?? true),
  } as unknown as RoleCatalogRepository;
  return { guard: new RolesGuard(reflector, requestContext, roleCatalogRepository), roleCatalogRepository };
}

describe("RolesGuard", () => {
  it("allows any authenticated user when no @Roles() and no @RequiresPermission() are present", async () => {
    const { guard } = makeGuard({ roles: ["employee"] });

    await expect(guard.canActivate(makeContext())).resolves.toBe(true);
  });

  it("rejects when @Roles() is present and the caller holds none of the required roles", async () => {
    const { guard } = makeGuard({ roles: ["employee"], requiredRoles: ["org_admin", "hr_ops"] });

    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(ForbiddenAppError);
  });

  it("passes the @Roles() check when the caller holds one of the required roles", async () => {
    const { guard } = makeGuard({ roles: ["hr_ops"], requiredRoles: ["org_admin", "hr_ops"] });

    await expect(guard.canActivate(makeContext())).resolves.toBe(true);
  });

  it("fails OPEN on @RequiresPermission() when the tenant has never defined that permission code — additive, zero risk to an already-live route", async () => {
    const { guard, roleCatalogRepository } = makeGuard({
      roles: ["employee"],
      requiredPermission: "payroll.run.approve",
      tenantId: "tenant-1",
      hasPermission: true,
    });

    await expect(guard.canActivate(makeContext())).resolves.toBe(true);
    expect(roleCatalogRepository.hasPermission).toHaveBeenCalledWith("tenant-1", ["employee"], "payroll.run.approve");
  });

  it("rejects @RequiresPermission() once the tenant has defined the permission but the caller's roles aren't linked to it", async () => {
    const { guard } = makeGuard({
      roles: ["employee"],
      requiredPermission: "payroll.run.approve",
      tenantId: "tenant-1",
      hasPermission: false,
    });

    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(ForbiddenAppError);
  });

  it("rejects @RequiresPermission() when there is no resolved tenant at all", async () => {
    const { guard } = makeGuard({
      roles: ["employee"],
      requiredPermission: "payroll.run.approve",
      tenantId: undefined,
      hasPermission: true,
    });

    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(ForbiddenAppError);
  });

  it("checks @Roles() and @RequiresPermission() independently — both must pass when a route carries both decorators", async () => {
    const { guard } = makeGuard({
      roles: ["hr_ops"],
      requiredRoles: ["org_admin", "hr_ops"],
      requiredPermission: "leave.approve",
      tenantId: "tenant-1",
      hasPermission: false,
    });

    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(ForbiddenAppError);
  });
});
