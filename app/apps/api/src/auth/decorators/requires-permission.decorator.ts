import { SetMetadata } from "@nestjs/common";

export const REQUIRES_PERMISSION_KEY = "requiresPermission";

/**
 * "Permissions enforcement" catalog gap closure — until now RoleDefinition/
 * PermissionDefinition/RoleDefinitionPermission (security/role-catalog/) was
 * a pure catalog RolesGuard never consulted. A route decorated with
 * @RequiresPermission(code) additionally requires that at least one of the
 * caller's roles (User.roles, matched against RoleDefinition.code) has a
 * RoleDefinitionPermission link to a PermissionDefinition with that code.
 *
 * Deliberately additive: a route with no @RequiresPermission() behaves
 * exactly as before (only @Roles() is checked, or nothing at all). This
 * never replaces @Roles() — both can be present on the same route, in which
 * case both checks must pass.
 */
export const RequiresPermission = (code: string) => SetMetadata(REQUIRES_PERMISSION_KEY, code);
