import { Query, Resolver } from "@nestjs/graphql";
import { DepartmentService } from "../../../org/department/department.service";
import { DepartmentType } from "../types/department.type";

/** Read-only — calls the SAME DepartmentService REST already uses. No mutations. */
@Resolver(() => DepartmentType)
export class DepartmentResolver {
  constructor(private readonly departmentService: DepartmentService) {}

  @Query(() => [DepartmentType])
  async departments(): Promise<DepartmentType[]> {
    return this.departmentService.list();
  }
}
