import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { LeaveLedgerRepository } from "../ledger/leave-ledger.repository";
import { LeavePolicyRepository, type EmployeeScope } from "../policy/leave-policy.repository";
import { prorateEntitlement, round2 } from "../prorate";
import { LeaveRequestRepository } from "../request/leave-request.repository";

type BalanceEmployee = EmployeeScope & { id: string; joiningDate: Date | null };

function currentYearWindow(now: Date): { yearStart: Date; yearEnd: Date } {
  return {
    yearStart: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)),
    yearEnd: new Date(Date.UTC(now.getUTCFullYear(), 11, 31, 23, 59, 59)),
  };
}

@Injectable()
export class LeaveBalanceService {
  constructor(
    private readonly policyRepository: LeavePolicyRepository,
    private readonly requestRepository: LeaveRequestRepository,
    private readonly ledgerRepository: LeaveLedgerRepository,
    private readonly currentEmployee: CurrentEmployeeService,
  ) {}

  async getMyBalances() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const now = new Date();
    const { yearStart, yearEnd } = currentYearWindow(now);

    const [leaveTypes, consumedByType] = await Promise.all([
      this.policyRepository.findDistinctLeaveTypes(tenantId),
      this.requestRepository.sumApprovedDaysByType(tenantId, employee.id, yearStart, yearEnd),
    ]);

    const balances = await Promise.all(
      leaveTypes.map(async (leaveType) => {
        // Resolved per-employee (Grade/Designation/Department override, falling back to
        // Tenant) rather than listing every raw policy row — otherwise an employee would
        // see balance cards for scope overrides that don't even apply to them.
        const policy = await this.policyRepository.findEffective(tenantId, leaveType, employee);
        if (!policy) return null;

        const prorated = prorateEntitlement(policy.annualDays, employee.joiningDate, now);
        const consumed = consumedByType[policy.leaveType] ?? 0;
        const ledgerNet = await this.ledgerRepository.sumForEmployeeYear(
          tenantId,
          employee.id,
          policy.leaveType,
          now.getUTCFullYear(),
        );
        return {
          leaveType: policy.leaveType,
          name: policy.name,
          entitlement: policy.annualDays,
          prorated,
          consumed,
          ledgerNet,
          available: Math.max(0, round2(prorated + ledgerNet - consumed)),
        };
      }),
    );
    return balances.filter((b): b is NonNullable<typeof b> => b !== null);
  }

  /** Used by LeaveRequestService when validating a new request, avoiding a redundant "current employee" resolve. */
  async getAvailable(tenantId: string, employee: BalanceEmployee, leaveType: string): Promise<number> {
    const policy = await this.policyRepository.findEffective(tenantId, leaveType, employee);
    if (!policy) return 0;

    const now = new Date();
    const { yearStart, yearEnd } = currentYearWindow(now);
    const prorated = prorateEntitlement(policy.annualDays, employee.joiningDate, now);
    const consumedByType = await this.requestRepository.sumApprovedDaysByType(tenantId, employee.id, yearStart, yearEnd);
    const consumed = consumedByType[leaveType] ?? 0;
    const ledgerNet = await this.ledgerRepository.sumForEmployeeYear(tenantId, employee.id, leaveType, now.getUTCFullYear());
    return Math.max(0, round2(prorated + ledgerNet - consumed));
  }
}
