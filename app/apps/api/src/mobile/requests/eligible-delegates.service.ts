import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { PrismaService } from "../../platform/prisma/prisma.service";

/**
 * People an employee may delegate approvals to. Replaces the admin-only people/user-access lookup the mobile picker
 * used to need: only id + display fields leave the server (no email, roles or personal data), restricted to active
 * accounts of active employees, never the caller.
 */
@Injectable()
export class EligibleDelegatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currentEmployee: CurrentEmployeeService,
  ) {}

  async list() {
    const { tenantId, userId } = await this.currentEmployee.resolve();
    const users = await this.prisma.withTenant(tenantId, (tx) =>
      tx.user.findMany({
        where: {
          tenantId,
          deletedAt: null,
          status: "Active",
          id: { not: userId },
          employeeId: { not: null },
          employee: { is: { tenantId, deletedAt: null, status: { equals: "Active", mode: "insensitive" } } },
        },
        select: {
          id: true,
          employee: { select: { legalName: true, employeeCode: true, department: { select: { name: true } } } },
        },
        orderBy: { employee: { legalName: "asc" } },
        take: 1000,
      }),
    );
    return users.flatMap((u) =>
      u.employee
        ? [{ userId: u.id, name: u.employee.legalName, code: u.employee.employeeCode, department: u.employee.department?.name ?? null }]
        : [],
    );
  }
}
