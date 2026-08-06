import { Injectable } from "@nestjs/common";
import type { ChannelMessageLog, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ChannelMessageLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.ChannelMessageLogUncheckedCreateInput, "tenantId">,
  ): Promise<ChannelMessageLog> {
    return this.prisma.withTenant(tenantId, (tx) => tx.channelMessageLog.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<ChannelMessageLog[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.channelMessageLog.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }
}
