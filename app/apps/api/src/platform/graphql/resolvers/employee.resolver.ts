import { Query, Resolver } from "@nestjs/graphql";
import { EmployeeService } from "../../../people/employee/employee.service";
import { EmployeeType } from "../types/employee.type";

/** Read-only — calls the SAME EmployeeService REST already uses. No mutations. */
@Resolver(() => EmployeeType)
export class EmployeeResolver {
  constructor(private readonly employeeService: EmployeeService) {}

  @Query(() => [EmployeeType])
  async employees(): Promise<EmployeeType[]> {
    return this.employeeService.list();
  }
}
