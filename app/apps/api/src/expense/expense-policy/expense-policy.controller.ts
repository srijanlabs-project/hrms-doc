import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateExpensePolicyDto } from "./dto/create-expense-policy.dto";
import { ExpensePolicyService } from "./expense-policy.service";

/** HTTP only — no business logic. Grade/Designation/Department travel-class/hotel-tier/category-cap limits. */
@Controller("expense/expense-policies")
@Roles("org_admin", "hr_ops")
export class ExpensePolicyController {
  constructor(private readonly service: ExpensePolicyService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateExpensePolicyDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }
}
