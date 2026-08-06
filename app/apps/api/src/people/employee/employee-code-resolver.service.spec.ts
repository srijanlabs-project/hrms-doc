import { EmployeeCodeResolverService } from "./employee-code-resolver.service";
import type { DepartmentRepository } from "../../org/department/department.repository";
import type { EmployeeRepository } from "./employee.repository";

describe("EmployeeCodeResolverService", () => {
  function makeService(departmentIndex: Map<string, string>, employeeIndex: Map<string, string>) {
    const departmentRepository = { indexByCode: jest.fn().mockResolvedValue(departmentIndex) } as unknown as DepartmentRepository;
    const employeeRepository = { indexByEmployeeCode: jest.fn().mockResolvedValue(employeeIndex) } as unknown as EmployeeRepository;
    return { service: new EmployeeCodeResolverService(departmentRepository, employeeRepository), departmentRepository, employeeRepository };
  }

  it("resolves a present departmentCode/managerEmployeeCode to their UUIDs", async () => {
    const { service } = makeService(new Map([["ENG", "dept-uuid-1"]]), new Map([["ENG-050", "emp-uuid-1"]]));

    const { resolved, rowErrors } = await service.resolveRows("tenant-1", [
      { employeeCode: "ENG-101", departmentCode: "ENG", managerEmployeeCode: "ENG-050" },
    ]);

    expect(rowErrors.size).toBe(0);
    expect(resolved[0]).toEqual({ employeeCode: "ENG-101", departmentId: "dept-uuid-1", managerId: "emp-uuid-1" });
  });

  it("hard-fails the row when a code column is present but unresolvable, instead of silently dropping the field", async () => {
    const { service } = makeService(new Map(), new Map());

    const { resolved, rowErrors } = await service.resolveRows("tenant-1", [
      { employeeCode: "ENG-101", departmentCode: "NOPE" },
    ]);

    expect(rowErrors.get(0)).toBe("No department found with the code 'NOPE'.");
    expect(resolved[0]).not.toHaveProperty("departmentId");
  });

  it("combines both a department and a manager lookup failure into one row error", async () => {
    const { service } = makeService(new Map(), new Map());

    const { rowErrors } = await service.resolveRows("tenant-1", [
      { employeeCode: "ENG-101", departmentCode: "NOPE", managerEmployeeCode: "GHOST" },
    ]);

    expect(rowErrors.get(0)).toBe("No department found with the code 'NOPE'. No employee found with the code 'GHOST'.");
  });

  it("leaves departmentId/managerId unset when the code column is absent entirely", async () => {
    const { service } = makeService(new Map([["ENG", "dept-uuid-1"]]), new Map());

    const { resolved, rowErrors } = await service.resolveRows("tenant-1", [{ employeeCode: "ENG-101" }]);

    expect(rowErrors.size).toBe(0);
    expect(resolved[0]).toEqual({ employeeCode: "ENG-101" });
  });

  it("builds each index exactly once per batch, regardless of row count", async () => {
    const { service, departmentRepository, employeeRepository } = makeService(
      new Map([["ENG", "dept-uuid-1"]]),
      new Map([["ENG-050", "emp-uuid-1"]]),
    );

    await service.resolveRows(
      "tenant-1",
      Array.from({ length: 5 }, (_, i) => ({ employeeCode: `ENG-${i}`, departmentCode: "ENG", managerEmployeeCode: "ENG-050" })),
    );

    expect(departmentRepository.indexByCode).toHaveBeenCalledTimes(1);
    expect(employeeRepository.indexByEmployeeCode).toHaveBeenCalledTimes(1);
  });
});
