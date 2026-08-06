import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";

/**
 * The curated "core system-of-record" snapshot: org structure, people, leave,
 * and payroll — not every table in the schema. A full pg_dump-parity backup
 * has no consumer here (no replica/PITR infra to restore into), so this
 * stays a bounded, meaningful cross-section rather than an exhaustive dump.
 */
export interface BackupSnapshot {
  legalEntities: unknown[];
  departments: unknown[];
  employees: unknown[];
  users: unknown[];
  leavePolicies: unknown[];
  leaveRequests: unknown[];
  employeeCompensations: unknown[];
  payrollRuns: unknown[];
}

export interface CreateBackupRecordInput {
  status: "Succeeded" | "Failed";
  triggeredBy: "Manual" | "Scheduled";
  tableCounts: Record<string, number>;
  fileId?: string;
  errorMessage?: string;
}

@Injectable()
export class BackupRepository {
  constructor(private readonly prisma: PrismaService) {}

  snapshotTenant(tenantId: string): Promise<BackupSnapshot> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        legalEntities,
        departments,
        employees,
        users,
        leavePolicies,
        leaveRequests,
        employeeCompensations,
        payrollRuns,
      ] = await Promise.all([
        tx.legalEntity.findMany({ where: { tenantId } }),
        tx.department.findMany({ where: { tenantId } }),
        tx.employee.findMany({ where: { tenantId } }),
        tx.user.findMany({ where: { tenantId }, select: { id: true, email: true, roles: true, status: true, employeeId: true, createdAt: true } }),
        tx.leavePolicy.findMany({ where: { tenantId } }),
        tx.leaveRequest.findMany({ where: { tenantId } }),
        // Intentionally the full history dump (no effectiveTo filter) — a backup should
        // capture every compensation row, not just the current one per employee.
        tx.employeeCompensation.findMany({ where: { tenantId } }),
        tx.payrollRun.findMany({ where: { tenantId } }),
      ]);
      return { legalEntities, departments, employees, users, leavePolicies, leaveRequests, employeeCompensations, payrollRuns };
    });
  }

  create(tenantId: string, input: CreateBackupRecordInput) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.backupRecord.create({
        data: { tenantId, ...input },
      }),
    );
  }

  findAll(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.backupRecord.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, include: { file: { select: { id: true, originalName: true, sizeBytes: true } } } }),
    );
  }

  findById(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.backupRecord.findFirst({ where: { id, tenantId }, include: { file: true } }),
    );
  }

  /**
   * "Restore" catalog gap closure — the real restore-execute pairing with
   * runForTenant()'s snapshot. Deliberately a merge/heal, not a wholesale
   * replace: every row in the snapshot is upserted back (create if missing,
   * overwrite if present) inside one transaction, but nothing NOT in the
   * snapshot is deleted — restoring never removes data created since the
   * backup was taken. Employees are upserted in two passes (without, then
   * with, managerId) since the self-referential FK can point at a row not
   * yet created in the same batch.
   */
  async restoreFromSnapshot(tenantId: string, snapshot: BackupSnapshot): Promise<number> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      let rowsRestored = 0;

      for (const row of snapshot.legalEntities as Record<string, unknown>[]) {
        await tx.legalEntity.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.departments as Record<string, unknown>[]) {
        await tx.department.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.employees as Record<string, unknown>[]) {
        const { managerId: _managerId, ...withoutManager } = row;
        await tx.employee.upsert({ where: { id: row.id as string }, create: withoutManager as never, update: withoutManager as never });
        rowsRestored++;
      }
      for (const row of snapshot.employees as Record<string, unknown>[]) {
        if (row.managerId) {
          await tx.employee.update({ where: { id: row.id as string }, data: { managerId: row.managerId as string } });
        }
      }
      for (const row of snapshot.users as Record<string, unknown>[]) {
        await tx.user.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.leavePolicies as Record<string, unknown>[]) {
        await tx.leavePolicy.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.leaveRequests as Record<string, unknown>[]) {
        await tx.leaveRequest.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.employeeCompensations as Record<string, unknown>[]) {
        await tx.employeeCompensation.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }
      for (const row of snapshot.payrollRuns as Record<string, unknown>[]) {
        await tx.payrollRun.upsert({ where: { id: row.id as string }, create: row as never, update: row as never });
        rowsRestored++;
      }

      return rowsRestored;
    });
  }

  createRestoreLog(
    tenantId: string,
    data: { backupSnapshotId: string; reason: string; performedByUserId: string; rowsRestored: number },
  ) {
    return this.prisma.withTenant(tenantId, (tx) => tx.restoreLog.create({ data: { ...data, tenantId } }));
  }

  findRestoreLogs(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.restoreLog.findMany({ where: { tenantId }, orderBy: { performedAt: "desc" } }));
  }
}
