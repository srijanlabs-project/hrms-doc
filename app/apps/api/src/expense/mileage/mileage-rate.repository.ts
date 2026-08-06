import { Injectable } from "@nestjs/common";
import type { MileageRate } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class MileageRateRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActive(tenantId: string): Promise<MileageRate[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.mileageRate.findMany({ where: { tenantId, active: true } }));
  }

  findActiveForVehicleType(tenantId: string, vehicleType: string): Promise<MileageRate | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.mileageRate.findFirst({ where: { tenantId, vehicleType, active: true } }));
  }

  upsert(tenantId: string, vehicleType: string, ratePerKm: number): Promise<MileageRate> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.mileageRate.upsert({
        where: { tenantId_vehicleType: { tenantId, vehicleType } },
        create: { tenantId, vehicleType, ratePerKm },
        update: { ratePerKm, active: true },
      }),
    );
  }
}
