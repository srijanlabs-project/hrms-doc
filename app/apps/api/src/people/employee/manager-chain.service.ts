import { Injectable } from "@nestjs/common";
import type { Employee } from "@prisma/client";
import { EmployeeRepository } from "./employee.repository";

/**
 * Foundation Phase 1 — the first manager-chain walker in this codebase.
 * Employee.managerId stays the sole reporting line consumed for routing
 * (ReportingLine's dotted/matrix/acting lines remain unconsumed, per the
 * org module's own docstring) — this just walks it more than one hop.
 */
@Injectable()
export class ManagerChainService {
  constructor(private readonly employeeRepository: EmployeeRepository) {}

  /**
   * Returns up to `maxHops` managers starting from the employee's own direct
   * manager (index 0 = hop 1, index 1 = hop 2, ...). Stops early at a null
   * managerId, a dangling reference, or a cycle (guarded by a visited set —
   * a misconfigured org chart must never infinite-loop this).
   */
  async walk(tenantId: string, employeeId: string, maxHops: number): Promise<Employee[]> {
    const chain: Employee[] = [];
    const visited = new Set<string>([employeeId]);

    const start = await this.employeeRepository.findById(tenantId, employeeId);
    let currentId: string | null = start?.managerId ?? null;

    while (currentId && chain.length < maxHops && !visited.has(currentId)) {
      const manager = await this.employeeRepository.findById(tenantId, currentId);
      if (!manager) break;
      visited.add(currentId);
      chain.push(manager);
      currentId = manager.managerId;
    }

    return chain;
  }
}
