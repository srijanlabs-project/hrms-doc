import { Args, Int, Query, Resolver } from "@nestjs/graphql";
import { EmployeeService } from "../../../people/employee/employee.service";
import { EmployeeType } from "../types/employee.type";
import { clampPage } from "../query-limits";

/** Read-only — calls the SAME EmployeeService REST already uses. No mutations. */
@Resolver(() => EmployeeType)
export class EmployeeResolver {
  constructor(private readonly employeeService: EmployeeService) {}

  /** Paged: `limit` defaults to 50 (max 200), `offset` to 0. */
  @Query(() => [EmployeeType])
  async employees(
    @Args("limit", { type: () => Int, nullable: true }) limit?: number,
    @Args("offset", { type: () => Int, nullable: true }) offset?: number,
  ): Promise<EmployeeType[]> {
    return this.employeeService.list(clampPage(limit, offset));
  }
}
