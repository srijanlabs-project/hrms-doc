import { Injectable } from "@nestjs/common";
import type { OtpChallenge, Session, Tenant, User } from "@prisma/client";
import { PrismaService } from "../platform/prisma/prisma.service";
import { sessionsToRevoke } from "./session-policy";

export type UserWithEmployeeName = User & { employee: { legalName: string; status: string } | null };

/**
 * Data access only. `findTenantByCode` and reads it feeds (findUserByEmail
 * for login) run before a session exists, so they use the plain
 * PrismaService client against the platform-plane `tenants` table (no RLS)
 * or scope explicitly by the tenant just resolved — never from an
 * unauthenticated caller's say-so. Everything else runs through
 * PrismaService.withTenant for RLS scoping, same as every other repository.
 */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findTenantByCode(code: string): Promise<Tenant | null> {
    return this.prisma.tenant.findUnique({ where: { code } });
  }

  findUserByEmail(tenantId: string, email: string): Promise<User | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({ where: { tenantId, email, deletedAt: null } }),
    );
  }

  findUserById(tenantId: string, id: string): Promise<User | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({ where: { id, tenantId, deletedAt: null } }),
    );
  }

  /** Used by ComplianceCalendarService to notify all admins of a tenant, not one specific employee. */
  findUsersWithAnyRole(tenantId: string, roles: string[]): Promise<User[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findMany({ where: { tenantId, deletedAt: null, roles: { hasSome: roles } } }),
    );
  }

  /** Includes the linked employee's name + status (app shell user menu, and the exit-portal branch on the frontend). */
  findUserByIdWithEmployeeName(tenantId: string, id: string): Promise<UserWithEmployeeName | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({
        where: { id, tenantId, deletedAt: null },
        include: { employee: { select: { legalName: true, status: true } } },
      }),
    );
  }

  /** Mobile number on the user's linked employee record (for SMS sign-in codes); null when there is none. */
  async findMobileNumberForUser(tenantId: string, userId: string): Promise<string | null> {
    const user = await this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({
        where: { id: userId, tenantId, deletedAt: null },
        select: { employee: { select: { mobileNumber: true } } },
      }),
    );
    return user?.employee?.mobileNumber ?? null;
  }

  /** Used by ExitStatusGuard on every non-exempt request; null if the user has no linked employee. */
  async findEmployeeStatusForUser(tenantId: string, userId: string): Promise<string | null> {
    const user = await this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({
        where: { id: userId, tenantId, deletedAt: null },
        select: { employee: { select: { status: true } } },
      }),
    );
    return user?.employee?.status ?? null;
  }

  /** Resolves the User account for an Employee (e.g. a manager) so other modules can notify or authorize by employee id. */
  findUserByEmployeeId(tenantId: string, employeeId: string): Promise<User | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findFirst({ where: { tenantId, employeeId, deletedAt: null } }),
    );
  }

  createUser(tenantId: string, data: { email: string; roles: string[]; employeeId: string }): Promise<User> {
    return this.prisma.withTenant(tenantId, (tx) => tx.user.create({ data: { ...data, tenantId } }));
  }

  createSession(
    tenantId: string,
    userId: string,
    expiresAt: Date,
    deviceInfo?: { userAgent?: string; ipAddress?: string; client?: string; deviceLabel?: string },
  ): Promise<Session> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.session.create({
        data: {
          tenantId,
          userId,
          expiresAt,
          userAgent: deviceInfo?.userAgent,
          ipAddress: deviceInfo?.ipAddress,
          client: deviceInfo?.client ?? "web",
          deviceLabel: deviceInfo?.deviceLabel,
        },
      }),
    );
  }

  /** Sliding-session support for mobile: pushes a still-valid session's expiry forward. */
  extendSession(tenantId: string, sessionId: string, expiresAt: Date): Promise<Session> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.session.update({ where: { id: sessionId }, data: { expiresAt } }),
    );
  }

  findActiveSession(tenantId: string, sessionId: string, userId: string): Promise<Session | null> {
    // Fail closed: Prisma silently drops an `undefined` filter, which would match any session of the user.
    if (!sessionId || !userId) return Promise.resolve(null);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.session.findFirst({ where: { id: sessionId, tenantId, userId } }),
    );
  }

  async revokeSession(tenantId: string, sessionId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.session.updateMany({ where: { id: sessionId, tenantId }, data: { revokedAt: new Date() } }),
    );
  }

  /** Device management: a session IS the device record for this v1 slice. */
  findActiveSessionsForUser(tenantId: string, userId: string): Promise<Session[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.session.findMany({
        where: { tenantId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { issuedAt: "desc" },
      }),
    );
  }

  /** True only when a still-active session of this user was actually revoked. */
  async revokeSessionForUser(tenantId: string, userId: string, sessionId: string): Promise<boolean> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.session.updateMany({ where: { id: sessionId, tenantId, userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    );
    return result.count > 0;
  }

  /** Keeps at most `max` active sessions for the user (web and mobile together), revoking the oldest beyond that. */
  async enforceSessionCap(tenantId: string, userId: string, max: number): Promise<number> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const active = await tx.session.findMany({
        where: { tenantId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, issuedAt: true },
      });
      const ids = sessionsToRevoke(active, max);
      if (ids.length === 0) return 0;
      const result = await tx.session.updateMany({ where: { id: { in: ids }, tenantId, userId, revokedAt: null }, data: { revokedAt: new Date() } });
      return result.count;
    });
  }

  /** Consumes any still-usable challenges for this user so only the newest request-otp call stays valid. */
  async invalidateOutstandingOtpChallenges(tenantId: string, userId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.updateMany({
        where: { tenantId, userId, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    );
  }

  createOtpChallenge(tenantId: string, userId: string, codeHash: string, expiresAt: Date): Promise<OtpChallenge> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.create({ data: { tenantId, userId, codeHash, expiresAt } }),
    );
  }

  findLatestOtpChallenge(tenantId: string, userId: string): Promise<OtpChallenge | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.findFirst({
        where: { tenantId, userId, consumedAt: null },
        orderBy: { issuedAt: "desc" },
      }),
    );
  }

  /** Tenant status is checked on every request (cached briefly by the guard) so a suspended tenant stops at once. */
  async findTenantStatus(tenantId: string): Promise<string | null> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { status: true } });
    return tenant?.status ?? null;
  }

  /** Atomically claims one verification attempt; false once the challenge has no attempts left. */
  async reserveOtpAttempt(tenantId: string, challengeId: string, maxAttempts: number): Promise<boolean> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.updateMany({
        where: { id: challengeId, tenantId, consumedAt: null, attemptCount: { lt: maxAttempts } },
        data: { attemptCount: { increment: 1 } },
      }),
    );
    return result.count === 1;
  }

  /** Atomically consumes a challenge; false if another request already did (prevents double use). */
  async consumeOtpChallengeOnce(tenantId: string, challengeId: string): Promise<boolean> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.updateMany({
        where: { id: challengeId, tenantId, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    );
    return result.count === 1;
  }

  async incrementOtpAttempt(tenantId: string, challengeId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.updateMany({
        where: { id: challengeId, tenantId },
        data: { attemptCount: { increment: 1 } },
      }),
    );
  }

  async consumeOtpChallenge(tenantId: string, challengeId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.otpChallenge.updateMany({
        where: { id: challengeId, tenantId },
        data: { consumedAt: new Date() },
      }),
    );
  }
}
