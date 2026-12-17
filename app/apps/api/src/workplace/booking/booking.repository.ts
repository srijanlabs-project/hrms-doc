import { Injectable } from "@nestjs/common";
import type { Prisma, WorkplaceBooking } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type BookingWithDetail = WorkplaceBooking & {
  resource: { id: string; type: string; name: string; capacity: number };
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeDetail = {
  resource: { select: { id: true, type: true, name: true, capacity: true } },
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.WorkplaceBookingInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class BookingRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.WorkplaceBookingUncheckedCreateInput, "tenantId">): Promise<BookingWithDetail> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.create({ data: { ...data, tenantId }, include: includeDetail }),
    );
  }

  /**
   * Capacity check + duplicate check + insert in one transaction, serialised per (resource, date) by a
   * transaction-scoped advisory lock, so parallel requests cannot both pass the capacity check and overbook.
   * Also enforces one Confirmed booking per employee per resource per day.
   */
  createWithinCapacity(
    tenantId: string,
    data: { resourceId: string; employeeId: string; bookingDate: Date; notes?: string; capacity: number },
  ): Promise<{ ok: true; booking: BookingWithDetail } | { ok: false; reason: "FULL" | "DUPLICATE" }> {
    const { capacity, ...row } = data;
    return this.prisma.withTenant(tenantId, async (tx) => {
      const lockKey = `booking:${row.resourceId}:${row.bookingDate.toISOString().slice(0, 10)}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      const mine = await tx.workplaceBooking.count({
        where: { tenantId, resourceId: row.resourceId, employeeId: row.employeeId, bookingDate: row.bookingDate, status: "Confirmed" },
      });
      if (mine > 0) return { ok: false as const, reason: "DUPLICATE" as const };
      const taken = await tx.workplaceBooking.count({
        where: { tenantId, resourceId: row.resourceId, bookingDate: row.bookingDate, status: "Confirmed" },
      });
      if (taken >= capacity) return { ok: false as const, reason: "FULL" as const };
      const booking = await tx.workplaceBooking.create({ data: { ...row, tenantId }, include: includeDetail });
      return { ok: true as const, booking };
    });
  }

  findById(tenantId: string, id: string): Promise<BookingWithDetail | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.findFirst({ where: { id, tenantId }, include: includeDetail }),
    );
  }

  countConfirmedForResourceOnDate(tenantId: string, resourceId: string, bookingDate: Date): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.count({ where: { tenantId, resourceId, bookingDate, status: "Confirmed" } }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<BookingWithDetail[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.findMany({ where: { tenantId, employeeId }, include: includeDetail, orderBy: { bookingDate: "desc" } }),
    );
  }

  findAll(tenantId: string): Promise<BookingWithDetail[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.findMany({ where: { tenantId }, include: includeDetail, orderBy: { bookingDate: "desc" } }),
    );
  }

  async cancel(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.workplaceBooking.updateMany({ where: { id, tenantId, status: "Confirmed" }, data: { status: "Cancelled" } }),
    );
    return result.count;
  }
}
