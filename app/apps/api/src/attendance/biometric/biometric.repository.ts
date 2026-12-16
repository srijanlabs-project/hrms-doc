import { Injectable } from "@nestjs/common";
import type { BiometricDevice, BiometricEvent, Prisma, Tenant } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class BiometricRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** `tenants` is the platform-plane table (no RLS) — safe to read before a tenant context exists. */
  findTenantByCode(code: string): Promise<Tenant | null> {
    return this.prisma.tenant.findUnique({ where: { code } });
  }

  findTenantById(id: string): Promise<Tenant | null> {
    return this.prisma.tenant.findUnique({ where: { id } });
  }

  createDevice(
    tenantId: string,
    data: Omit<Prisma.BiometricDeviceUncheckedCreateInput, "tenantId" | "id" | "createdAt">,
  ): Promise<BiometricDevice> {
    return this.prisma.withTenant(tenantId, (tx) => tx.biometricDevice.create({ data: { ...data, tenantId } }));
  }

  findDevices(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.biometricDevice.findMany({
        where: { tenantId },
        include: { geoFence: { select: { name: true } } },
        orderBy: { name: "asc" },
      }),
    );
  }

  findDeviceById(tenantId: string, id: string): Promise<BiometricDevice | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.biometricDevice.findFirst({ where: { id, tenantId } }));
  }

  updateDevice(tenantId: string, id: string, data: Prisma.BiometricDeviceUncheckedUpdateInput): Promise<BiometricDevice> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.biometricDevice.findFirstOrThrow({ where: { id, tenantId } });
      return tx.biometricDevice.update({ where: { id }, data });
    });
  }

  async touchDevice(tenantId: string, id: string, at: Date): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.biometricDevice.updateMany({ where: { id, tenantId }, data: { lastEventAt: at } }));
  }

  findEvent(tenantId: string, deviceId: string, employeeNo: string, eventTime: Date): Promise<BiometricEvent | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.biometricEvent.findFirst({ where: { tenantId, deviceId, employeeNo, eventTime } }),
    );
  }

  createEvent(
    tenantId: string,
    data: Omit<Prisma.BiometricEventUncheckedCreateInput, "tenantId" | "id" | "createdAt">,
  ): Promise<BiometricEvent> {
    return this.prisma.withTenant(tenantId, (tx) => tx.biometricEvent.create({ data: { ...data, tenantId } }));
  }

  listEvents(tenantId: string, opts: { deviceId?: string; status?: string; take?: number }) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.biometricEvent.findMany({
        where: { tenantId, ...(opts.deviceId ? { deviceId: opts.deviceId } : {}), ...(opts.status ? { status: opts.status } : {}) },
        orderBy: { createdAt: "desc" },
        take: opts.take ?? 100,
      }),
    );
  }
}
