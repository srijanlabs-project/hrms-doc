import { Injectable } from "@nestjs/common";
import type { GeoFence, GeoFenceExemption } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { GeofenceMode } from "./geo";

export const GEOFENCE_MODE_SETTING_KEY = "attendance.geofence.mode";
export const SELFIE_SETTING_KEY = "attendance.selfie.required";
export type SelfieMode = "Off" | "Optional" | "Required";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class GeofenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { name: string; latitude: number; longitude: number; radiusMeters: number }): Promise<GeoFence> {
    return this.prisma.withTenant(tenantId, (tx) => tx.geoFence.create({ data: { ...data, tenantId } }));
  }

  update(
    tenantId: string,
    id: string,
    data: Partial<{ name: string; latitude: number; longitude: number; radiusMeters: number; isActive: boolean }>,
  ): Promise<GeoFence> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.geoFence.findFirstOrThrow({ where: { id, tenantId } });
      return tx.geoFence.update({ where: { id }, data });
    });
  }

  findAll(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.geoFence.findMany({
        where: { tenantId },
        include: { _count: { select: { assignments: true } } },
        orderBy: { name: "asc" },
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<GeoFence | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.geoFence.findFirst({ where: { id, tenantId } }));
  }

  /** The fences this employee may punch at: their assigned ones if any, else every active fence in the tenant. */
  findApplicableForEmployee(tenantId: string, employeeId: string): Promise<GeoFence[]> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const assigned = await tx.geoFenceAssignment.findMany({ where: { tenantId, employeeId }, select: { geoFenceId: true } });
      return tx.geoFence.findMany({
        where: { tenantId, isActive: true, ...(assigned.length ? { id: { in: assigned.map((a) => a.geoFenceId) } } : {}) },
        orderBy: { name: "asc" },
      });
    });
  }

  replaceAssignments(tenantId: string, geoFenceId: string, employeeIds: string[]): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.geoFenceAssignment.deleteMany({ where: { tenantId, geoFenceId } });
      if (employeeIds.length) {
        await tx.geoFenceAssignment.createMany({
          data: employeeIds.map((employeeId) => ({ tenantId, geoFenceId, employeeId })),
          skipDuplicates: true,
        });
      }
    });
  }

  findAssignedEmployeeIds(tenantId: string, geoFenceId: string): Promise<string[]> {
    return this.prisma.withTenant(tenantId, async (tx) =>
      (await tx.geoFenceAssignment.findMany({ where: { tenantId, geoFenceId }, select: { employeeId: true } })).map((a) => a.employeeId),
    );
  }

  isExempt(tenantId: string, employeeId: string): Promise<boolean> {
    return this.prisma.withTenant(tenantId, async (tx) => (await tx.geoFenceExemption.count({ where: { tenantId, employeeId } })) > 0);
  }

  listExemptions(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.geoFenceExemption.findMany({
        where: { tenantId },
        include: { employee: { select: { employeeCode: true, legalName: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  addExemption(tenantId: string, employeeId: string, reason?: string): Promise<GeoFenceExemption> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.geoFenceExemption.upsert({
        where: { employeeId },
        create: { tenantId, employeeId, reason },
        update: { reason },
      }),
    );
  }

  /** Number of exemptions removed (0 when the employee had none). */
  async removeExemption(tenantId: string, employeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) => tx.geoFenceExemption.deleteMany({ where: { tenantId, employeeId } }));
    return result.count;
  }

  /** Tenant policy lives in the generic SystemSetting store. Defaults to Enforce — a tenant that never configured fences is unaffected (no fences ⇒ nothing to enforce). */
  async getMode(tenantId: string): Promise<GeofenceMode> {
    const row = await this.prisma.withTenant(tenantId, (tx) =>
      tx.systemSetting.findFirst({ where: { tenantId, key: GEOFENCE_MODE_SETTING_KEY } }),
    );
    return row?.value === "Warn" || row?.value === "Off" ? row.value : "Enforce";
  }

  async setMode(tenantId: string, mode: GeofenceMode): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.systemSetting.upsert({
        where: { tenantId_key: { tenantId, key: GEOFENCE_MODE_SETTING_KEY } },
        create: { tenantId, key: GEOFENCE_MODE_SETTING_KEY, value: mode, description: "Mobile punch geofence policy: Enforce | Warn | Off" },
        update: { value: mode },
      }),
    );
  }

  /** Selfie-on-punch policy (tenant SystemSetting `attendance.selfie.required`): Off (default) | Optional | Required. */
  async getSelfieMode(tenantId: string): Promise<SelfieMode> {
    const row = await this.prisma.withTenant(tenantId, (tx) => tx.systemSetting.findFirst({ where: { tenantId, key: SELFIE_SETTING_KEY } }));
    return row?.value === "Optional" || row?.value === "Required" ? row.value : "Off";
  }

  /** True when the file exists in this tenant and was uploaded by this user (a selfie must be the caller's own upload). */
  async isOwnUpload(tenantId: string, userId: string, fileId: string): Promise<boolean> {
    return this.prisma.withTenant(tenantId, async (tx) => (await tx.storedFile.count({ where: { id: fileId, tenantId, uploadedByUserId: userId } })) > 0);
  }
}
