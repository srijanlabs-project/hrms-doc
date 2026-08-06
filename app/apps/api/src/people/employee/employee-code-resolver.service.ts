import { Injectable } from "@nestjs/common";
import { DepartmentRepository } from "../../org/department/department.repository";
import { EmployeeRepository } from "./employee.repository";

/**
 * "All upload" gap closure — resolves the spreadsheet-friendly
 * departmentCode/managerEmployeeCode columns on an Employee import row to
 * the departmentId/managerId UUIDs CreateEmployeeDto actually needs, mirroring
 * CompanySetupRepository's code->UUID index-map pattern exactly. Shared by
 * both Employee bulk-import paths (the standalone one and Generic Import's
 * Employee entity type) rather than duplicated in each.
 *
 * Correctness rule: a code column that's PRESENT but doesn't resolve is a
 * hard row failure — silently dropping it to undefined would make
 * @IsOptional() treat it as "not provided" and create the employee with no
 * department/manager instead of surfacing the mistake. A code column that's
 * ABSENT entirely is left unset, unchanged from today's behavior.
 */
@Injectable()
export class EmployeeCodeResolverService {
  constructor(
    private readonly departmentRepository: DepartmentRepository,
    private readonly employeeRepository: EmployeeRepository,
  ) {}

  async resolveRows(
    tenantId: string,
    rows: Record<string, unknown>[],
  ): Promise<{ resolved: Record<string, unknown>[]; rowErrors: Map<number, string> }> {
    const [departmentIndex, employeeIndex] = await Promise.all([
      this.departmentRepository.indexByCode(tenantId),
      this.employeeRepository.indexByEmployeeCode(tenantId),
    ]);

    const rowErrors = new Map<number, string>();
    const resolved = rows.map((row, index) => {
      const { departmentCode, managerEmployeeCode, ...rest } = row as {
        departmentCode?: string;
        managerEmployeeCode?: string;
        [key: string]: unknown;
      };
      const out: Record<string, unknown> = { ...rest };

      if (departmentCode !== undefined && departmentCode !== "") {
        const departmentId = departmentIndex.get(String(departmentCode));
        if (!departmentId) {
          rowErrors.set(index, `No department found with the code '${departmentCode}'.`);
        } else {
          out.departmentId = departmentId;
        }
      }

      if (managerEmployeeCode !== undefined && managerEmployeeCode !== "") {
        const managerId = employeeIndex.get(String(managerEmployeeCode));
        if (!managerId) {
          const existing = rowErrors.get(index);
          rowErrors.set(
            index,
            existing
              ? `${existing} No employee found with the code '${managerEmployeeCode}'.`
              : `No employee found with the code '${managerEmployeeCode}'.`,
          );
        } else {
          out.managerId = managerId;
        }
      }

      return out;
    });

    return { resolved, rowErrors };
  }
}
