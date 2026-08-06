import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { CreateDependentDto } from "./dto/create-dependent.dto";
import { DependentService } from "./dependent.service";

/** HTTP only — no business logic. */
@Controller("people/employees/:employeeId/dependents")
export class DependentController {
  constructor(private readonly service: DependentService) {}

  @Post()
  @HttpCode(201)
  async create(@Param("employeeId") employeeId: string, @Body() dto: CreateDependentDto) {
    const data = await this.service.create(employeeId, dto);
    return { data };
  }

  @Get()
  async listForEmployee(@Param("employeeId") employeeId: string) {
    const data = await this.service.listForEmployee(employeeId);
    return { data };
  }

  @Delete(":id")
  @HttpCode(200)
  async remove(@Param("employeeId") employeeId: string, @Param("id") id: string) {
    const data = await this.service.remove(employeeId, id);
    return { data };
  }
}
