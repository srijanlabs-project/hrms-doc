import { Injectable } from "@nestjs/common";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { isAdminTierPermission } from "../../security/role-catalog/permission-catalog";
import { BUILT_IN_ROLES } from "./dto/provision-login.dto";
import { assertCanChangeRoles, assertCanGrantRolesAtProvisioning, assertNotLastOrgAdmin, removesOrgAdmin } from "./role-policy";
import { UserAccessRepository, type EmployeeAccessRow } from "./user-access.repository";

const DEFAULT_ROLES: string[] = ["employee"];

export interface AssignableRoleOption {
  code: string;
  name: string;
  builtIn: boolean;
  /** Admin tier: only an org_admin may assign it (org_admin/hr_ops, or a custom role linked to admin-tier permissions). */
  adminTier: boolean;
  description?: string | null;
}

const BUILT_IN_OPTIONS: Record<string, { name: string; description: string }> = {
  employee: { name: "Employee", description: "Self-service access for every employee." },
  manager: { name: "Manager", description: "Approves requests for their reporting line." },
  hr_ops: { name: "HR", description: "HR operations: people, payroll, recruitment administration." },
  org_admin: { name: "Company Org Admin", description: "Full company administration." },
};

/** Why one employee couldn't be given a login — surfaced per row so a 50-person bulk run explains its skips instead of just reporting a count. */
export type ProvisionSkipReason = "AlreadyHasLogin" | "NoPersonalEmail" | "EmailAlreadyUsed" | "NotActive";

export interface ProvisionResult {
  employeeId: string;
  employeeCode: string;
  legalName: string;
  created: boolean;
  email?: string;
  skipReason?: ProvisionSkipReason;
}

/**
 * W1·E03 gap closure: creating the login for an existing employee. Until now
 * a User row was only ever minted in two places — company provisioning (the
 * first org_admin) and OfferService's offer→employee conversion — so anyone
 * added via Bulk Import or created directly in the directory had an employee
 * record but no way to sign in. Setting up a 50-person company therefore had
 * no non-manual path to logins at all.
 *
 * There is no password to set: auth is workspace-code + email + OTP, so a
 * "login" is exactly one User row (email, roles, employeeId link). Email is
 * taken from Employee.personalEmail, which User.email must match for the
 * OTP lookup to resolve.
 *
 * provisionMissing() is deliberately idempotent and never throws on a single
 * bad row — it reports per-employee outcomes so a bulk run over an imported
 * roster is safe to re-run after fixing the rows it skipped.
 */
@Injectable()
export class UserAccessService {
  constructor(
    private readonly repository: UserAccessRepository,
    private readonly requestContext: RequestContextService,
    private readonly audit: AuditService,
  ) {}

  private get tenantId(): string {
    return this.requestContext.tenantId!;
  }

  list(): Promise<EmployeeAccessRow[]> {
    return this.repository.findEmployeeAccess(this.tenantId);
  }

  /** Built-in roles plus the custom roles defined in the role catalog, each flagged admin tier or not. */
  async listAssignableRoles(): Promise<AssignableRoleOption[]> {
    const defs = await this.repository.findAllRoleDefinitions(this.tenantId);
    const options: AssignableRoleOption[] = BUILT_IN_ROLES.map((code) => ({
      code,
      name: BUILT_IN_OPTIONS[code]!.name,
      description: BUILT_IN_OPTIONS[code]!.description,
      builtIn: true,
      adminTier: code === "org_admin" || code === "hr_ops",
    }));
    for (const def of defs) {
      if ((BUILT_IN_ROLES as readonly string[]).includes(def.code)) continue;
      if (this.isBuiltInLookalike(def.code)) continue;
      options.push({ code: def.code, name: def.name, description: def.description, builtIn: false, adminTier: def.permissions.some(isAdminTierPermission) });
    }
    return options;
  }

  private isBuiltInLookalike(code: string): boolean {
    return (BUILT_IN_ROLES as readonly string[]).includes(code.toLowerCase()) && !(BUILT_IN_ROLES as readonly string[]).includes(code);
  }

  /**
   * Validates every requested/held role code and returns which custom codes are admin tier.
   * A role must be a built-in or defined in the tenant's role catalog; roles the target already
   * holds (`heldRoles`) are only classified, never rejected (a catalog role may have been deleted since).
   */
  private async resolveRoles(requested: readonly string[], heldRoles: readonly string[] = []): Promise<{ privilegedCustomRoles: string[] }> {
    const builtIns = BUILT_IN_ROLES as readonly string[];
    const customRequested = requested.filter((r) => !builtIns.includes(r));
    const lookup = [...new Set([...customRequested, ...heldRoles.filter((r) => !builtIns.includes(r))])];
    if (lookup.length === 0) return { privilegedCustomRoles: [] };
    const defs = await this.repository.findRoleDefinitions(this.tenantId, lookup);
    const known = new Set(defs.map((d) => d.code));
    const unknown = customRequested.filter((r) => !known.has(r) || this.isBuiltInLookalike(r));
    if (unknown.length > 0) {
      throw new ValidationAppError([
        { field: "roles", code: "UNKNOWN_ROLE", message: `Unknown role(s): ${unknown.join(", ")}. Use a built-in role or one defined in Roles & Permissions.` },
      ]);
    }
    return { privilegedCustomRoles: defs.filter((d) => d.permissions.some(isAdminTierPermission)).map((d) => d.code) };
  }

  /** Single-employee provisioning — the correction path (fix a typo'd email, then retry one person rather than the whole roster). */
  async provisionOne(employeeId: string, roles?: string[]): Promise<ProvisionResult> {
    const { privilegedCustomRoles } = await this.resolveRoles(roles ?? DEFAULT_ROLES);
    assertCanGrantRolesAtProvisioning(this.requestContext.roles, roles ?? DEFAULT_ROLES, privilegedCustomRoles);
    const rows = await this.repository.findEmployeeAccess(this.tenantId);
    const row = rows.find((r) => r.employeeId === employeeId);
    if (!row) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    return this.provisionRow(row, roles ?? DEFAULT_ROLES);
  }

  /** Bulk path: every employee that has no login yet. Idempotent — employees who already have one are reported as skipped, not re-created or errored. */
  async provisionMissing(roles?: string[]): Promise<{ created: number; skipped: number; results: ProvisionResult[] }> {
    const { privilegedCustomRoles } = await this.resolveRoles(roles ?? DEFAULT_ROLES);
    assertCanGrantRolesAtProvisioning(this.requestContext.roles, roles ?? DEFAULT_ROLES, privilegedCustomRoles);
    const rows = await this.repository.findEmployeeAccess(this.tenantId);
    const results: ProvisionResult[] = [];
    for (const row of rows) {
      if (row.user) continue; // Already has a login — not a skip worth reporting on a bulk run over the whole roster.
      results.push(await this.provisionRow(row, roles ?? DEFAULT_ROLES));
    }
    const created = results.filter((r) => r.created).length;
    return { created, skipped: results.length - created, results };
  }

  async updateRoles(userId: string, roles: string[]) {
    const target = await this.repository.findUserForRoleChange(this.tenantId, userId);
    if (!target) {
      throw new NotFoundAppError("OBJ-USER", "User not found.");
    }
    const { privilegedCustomRoles } = await this.resolveRoles(roles, target.roles);
    assertCanChangeRoles({
      privilegedCustomRoles,
      actorUserId: this.requestContext.userId ?? "",
      actorRoles: this.requestContext.roles,
      targetUserId: userId,
      currentRoles: target.roles,
      newRoles: roles,
    });
    if (removesOrgAdmin(target.roles, roles) && target.status === "Active") {
      assertNotLastOrgAdmin(await this.repository.countActiveOrgAdmins(this.tenantId, userId));
    }
    const count = await this.repository.updateRoles(this.tenantId, userId, roles);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-USER", "User not found.");
    }
    await this.audit.record({ entityType: "User", entityId: userId, action: "RolesUpdated", before: { roles: target.roles }, after: { roles } });
    return { id: userId, roles };
  }

  private async provisionRow(row: EmployeeAccessRow, roles: string[]): Promise<ProvisionResult> {
    const base = { employeeId: row.employeeId, employeeCode: row.employeeCode, legalName: row.legalName };

    if (row.user) return { ...base, created: false, skipReason: "AlreadyHasLogin" };
    // A separated employee would be blocked by ExitStatusGuard on their first request anyway — don't mint an account that can't be used.
    if (row.status === "Separated") return { ...base, created: false, skipReason: "NotActive" };
    if (!row.personalEmail) return { ...base, created: false, skipReason: "NoPersonalEmail" };

    const email = row.personalEmail.trim().toLowerCase();
    const existing = await this.repository.findUserByEmail(this.tenantId, email);
    // Same address already signs in as someone else in this company (e.g. a shared inbox, or a rehire whose old account was never relinked).
    if (existing) return { ...base, created: false, skipReason: "EmailAlreadyUsed" };

    try {
      const user = await this.repository.createUser(this.tenantId, { email, roles, employeeId: row.employeeId });
      await this.audit.record({
        entityType: "User",
        entityId: user.id,
        action: "LoginProvisioned",
        after: { email, roles, employeeId: row.employeeId },
      });
      return { ...base, created: true, email };
    } catch (err) {
      // Lost a race against a concurrent provision for the same email — report it like the pre-check would have, don't fail the whole batch.
      if (this.repository.isUniqueViolation(err)) {
        return { ...base, created: false, skipReason: "EmailAlreadyUsed" };
      }
      throw err;
    }
  }
}
