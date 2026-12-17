import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, Length, Matches } from "class-validator";

/**
 * The built-in login roles. RolesGuard/@Roles() only ever name these four ("employee" is
 * named by no decorator: it reads as "authenticated, no elevated access"). org_admin and
 * hr_ops are admin tier: UserAccessService (role-policy.ts) rejects any non-org_admin caller
 * who tries to grant or alter them.
 */
export const BUILT_IN_ROLES = ["employee", "manager", "hr_ops", "org_admin"] as const;
export type BuiltInRole = (typeof BUILT_IN_ROLES)[number];
/** @deprecated kept for existing imports — same as BUILT_IN_ROLES. */
export const ASSIGNABLE_ROLES = BUILT_IN_ROLES;
export type AssignableRole = BuiltInRole;

/**
 * Role codes accepted by the DTOs: the built-ins or any custom role defined in the tenant's role
 * catalog (role_definitions). Shape is checked here; that a custom code actually exists in the
 * catalog is checked by UserAccessService (a typo can't mint an account matching no role).
 */
export const ROLE_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]*$/;

export class ProvisionLoginDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  @Matches(ROLE_CODE_PATTERN, { each: true, message: "each role must be a role code (letters, digits, dot, dash, underscore)" })
  roles?: string[];
}
