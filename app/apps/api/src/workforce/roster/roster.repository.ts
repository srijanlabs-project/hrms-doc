import { Injectable } from "@nestjs/common";
import { Prisma as PrismaNs } from "@prisma/client";
import type { Prisma, RosterEntry, RosterSwapRequest, ShiftDefinition } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type RosterEntryWithShift = RosterEntry & {
  shift: ShiftDefinition;
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeEntry = {
  shift: true,
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.RosterEntryInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class RosterRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsertEntry(
    tenantId: string,
    data: { employeeId: string; shiftId: string; date: Date },
  ): Promise<RosterEntryWithShift> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.upsert({
        where: { tenantId_employeeId_date: { tenantId, employeeId: data.employeeId, date: data.date } },
        create: { ...data, tenantId },
        update: { shiftId: data.shiftId, status: "Draft" },
        include: includeEntry,
      }),
    );
  }

  findForEmployeeRange(tenantId: string, employeeId: string, from: Date, to: Date): Promise<RosterEntryWithShift[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.findMany({
        where: { tenantId, employeeId, date: { gte: from, lte: to } },
        include: includeEntry,
        orderBy: { date: "asc" },
      }),
    );
  }

  findForRange(tenantId: string, from: Date, to: Date): Promise<RosterEntryWithShift[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.findMany({
        where: { tenantId, date: { gte: from, lte: to } },
        include: includeEntry,
        orderBy: [{ date: "asc" }, { employee: { legalName: "asc" } }],
      }),
    );
  }

  async publishRange(tenantId: string, from: Date, to: Date): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.updateMany({
        where: { tenantId, date: { gte: from, lte: to }, status: "Draft" },
        data: { status: "Published" },
      }),
    );
    return result.count;
  }

  findEntryById(tenantId: string, id: string): Promise<RosterEntryWithShift | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.findFirst({ where: { id, tenantId }, include: includeEntry }),
    );
  }

  reassignEntry(tenantId: string, id: string, employeeId: string): Promise<void> {
    return this.prisma
      .withTenant(tenantId, (tx) => tx.rosterEntry.update({ where: { id }, data: { employeeId } }))
      .then(() => undefined);
  }

  createSwapRequest(
    tenantId: string,
    data: {
      rosterEntryId: string;
      requestedByEmployeeId: string;
      counterpartEmployeeId: string;
      reason?: string;
    },
  ): Promise<RosterSwapRequest> {
    return this.prisma.withTenant(tenantId, (tx) => tx.rosterSwapRequest.create({ data: { ...data, tenantId, status: "AwaitingCounterpart" } }));
  }

  findSwapById(tenantId: string, id: string): Promise<RosterSwapRequest | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.rosterSwapRequest.findFirst({ where: { id, tenantId } }));
  }

  findSwapsForEmployee(tenantId: string, employeeId: string): Promise<RosterSwapRequest[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.findMany({
        where: { tenantId, OR: [{ requestedByEmployeeId: employeeId }, { counterpartEmployeeId: employeeId }] },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  /** Pending swaps requested by any of the given employeeIds (caller resolves "my direct reports" first). */
  findPendingSwapsForRequesters(tenantId: string, requesterEmployeeIds: string[]): Promise<RosterSwapRequest[]> {
    if (requesterEmployeeIds.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.findMany({
        where: { tenantId, status: "Pending", requestedByEmployeeId: { in: requesterEmployeeIds } },
        orderBy: { createdAt: "asc" },
      }),
    );
  }

  /** Guarded Pending -> Approved/Rejected transition; returns rows changed (0 = another decision already won). */
  async decideSwap(
    tenantId: string,
    id: string,
    data: { status: string; decisionNote?: string; decidedByUserId: string },
  ): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.updateMany({ where: { id, tenantId, status: "Pending" }, data: { ...data, decidedAt: new Date() } }),
    );
    return result.count;
  }

  /**
   * Approve a swap atomically: guarded Pending -> Approved, then move the entry from the requester to the
   * counterpart in the SAME transaction. Returns "lost" if another decision won, "collision" if the
   * counterpart already has a roster entry that day (or the entry no longer belongs to the requester).
   */
  approveSwapAndReassign(
    tenantId: string,
    swap: { id: string; rosterEntryId: string; requestedByEmployeeId: string; counterpartEmployeeId: string },
    data: { decisionNote?: string; decidedByUserId: string },
  ): Promise<"ok" | "lost" | "collision"> {
    return this.prisma
      .withTenant(tenantId, async (tx) => {
        const won = await tx.rosterSwapRequest.updateMany({
          where: { id: swap.id, tenantId, status: "Pending" },
          data: { status: "Approved", ...data, decidedAt: new Date() },
        });
        if (won.count !== 1) return "lost" as const;
        const moved = await tx.rosterEntry.updateMany({
          where: { id: swap.rosterEntryId, tenantId, employeeId: swap.requestedByEmployeeId },
          data: { employeeId: swap.counterpartEmployeeId },
        });
        if (moved.count !== 1) throw new SwapCollision();
        return "ok" as const;
      })
      .catch((err: unknown) => {
        if (err instanceof SwapCollision) return "collision" as const;
        if (err instanceof PrismaNs.PrismaClientKnownRequestError && err.code === "P2002") return "collision" as const;
        throw err;
      });
  }

  findEntryForEmployeeOnDate(tenantId: string, employeeId: string, date: Date) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterEntry.findFirst({ where: { tenantId, employeeId, date }, select: { id: true } }),
    );
  }

  findOpenSwapForEntry(tenantId: string, rosterEntryId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.findFirst({
        where: { tenantId, rosterEntryId, status: { in: ["AwaitingCounterpart", "Pending"] } },
        select: { id: true },
      }),
    );
  }

  /** Counterpart's guarded response to a swap proposal: AwaitingCounterpart -> Pending (accept) or Rejected (decline). */
  async respondToSwap(tenantId: string, id: string, counterpartEmployeeId: string, accept: boolean): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.updateMany({
        where: { id, tenantId, counterpartEmployeeId, status: "AwaitingCounterpart" },
        data: accept ? { status: "Pending" } : { status: "Rejected", decisionNote: "Declined by counterpart", decidedAt: new Date() },
      }),
    );
    return result.count;
  }

  async withdrawSwap(tenantId: string, id: string, requestedByEmployeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.rosterSwapRequest.updateMany({
        where: { id, tenantId, requestedByEmployeeId, status: { in: ["AwaitingCounterpart", "Pending"] } },
        data: { status: "Withdrawn" },
      }),
    );
    return result.count;
  }
}

class SwapCollision extends Error {}
