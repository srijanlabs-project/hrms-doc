import { Injectable } from "@nestjs/common";
import type { MobileDevice, Notification } from "@prisma/client";
import { PrismaService } from "../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class MobileRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsertDevice(
    tenantId: string,
    userId: string,
    data: { installId: string; platform: string; deviceName?: string; osVersion?: string; appVersion?: string },
  ): Promise<MobileDevice> {
    const { installId, ...rest } = data;
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.mobileDevice.upsert({
        where: { tenantId_userId_installId: { tenantId, userId, installId } },
        create: { tenantId, userId, installId, ...rest },
        update: { ...rest, lastSeenAt: new Date() },
      }),
    );
  }

  touchDevice(tenantId: string, userId: string, installId: string): Promise<unknown> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.mobileDevice.updateMany({ where: { tenantId, userId, installId }, data: { lastSeenAt: new Date() } }),
    );
  }

  findDevicesForUser(tenantId: string, userId: string): Promise<MobileDevice[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.mobileDevice.findMany({ where: { tenantId, userId }, orderBy: { lastSeenAt: "desc" } }),
    );
  }

  /** New notifications since a timestamp (oldest first, so the app can post them in order). */
  findNotificationsSince(tenantId: string, userId: string, since: Date, take = 50): Promise<Notification[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notification.findMany({ where: { tenantId, userId, createdAt: { gt: since } }, orderBy: { createdAt: "asc" }, take }),
    );
  }

  countUnread(tenantId: string, userId: string): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) => tx.notification.count({ where: { tenantId, userId, readAt: null } }));
  }

  /** Minimum app version the server will serve (SystemSetting `mobile.minAppVersion`), so a broken old build can be forced to update. */
  async getMinAppVersion(tenantId: string): Promise<string | null> {
    const row = await this.prisma.withTenant(tenantId, (tx) =>
      tx.systemSetting.findFirst({ where: { tenantId, key: "mobile.minAppVersion" } }),
    );
    return row?.value ?? null;
  }
}
