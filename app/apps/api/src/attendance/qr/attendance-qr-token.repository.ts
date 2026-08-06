import { Injectable } from "@nestjs/common";
import type { AttendanceQrToken } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class AttendanceQrTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, label: string): Promise<AttendanceQrToken> {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceQrToken.create({ data: { tenantId, label } }));
  }

  findAll(tenantId: string): Promise<AttendanceQrToken[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceQrToken.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }

  /** The scanning employee is already authenticated within their own tenant — this just confirms the token they scanned actually belongs to that tenant and is still active. */
  findActiveByToken(tenantId: string, token: string): Promise<AttendanceQrToken | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceQrToken.findFirst({ where: { tenantId, token, isActive: true } }));
  }

  setActive(tenantId: string, id: string, isActive: boolean): Promise<AttendanceQrToken> {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceQrToken.update({ where: { id }, data: { isActive } }));
  }
}
