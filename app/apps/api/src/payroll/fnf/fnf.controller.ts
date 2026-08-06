import { Body, Controller, Get, HttpCode, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateFnfCaseDto } from "./dto/create-fnf-case.dto";
import { FnfService } from "./fnf.service";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/09-payroll/07-full-and-final-settlement.md */
@Controller("payroll/fnf/cases")
@Roles("org_admin", "hr_ops")
export class FnfController {
  constructor(private readonly service: FnfService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateFnfCaseDto) {
    const data = await this.service.createFromExit(dto.employeeId, dto);
    return { data };
  }

  @Get()
  async listAll() {
    const data = await this.service.listAll();
    return { data };
  }

  @Get(":id")
  async getById(@Param("id") id: string) {
    const data = await this.service.getById(id);
    return { data };
  }

  /** "F&F statement PDF" gap closure — a real, print-ready document, not just JSON. */
  @Get(":id/pdf")
  async getStatementPdf(@Param("id") id: string, @Res() res: Response) {
    const buffer = await this.service.getStatementPdf(id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="fnf-statement-${id}.pdf"`);
    res.send(buffer);
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id") id: string) {
    const data = await this.service.approve(id);
    return { data };
  }

  @Post(":id/release")
  @HttpCode(200)
  async release(@Param("id") id: string) {
    const data = await this.service.release(id);
    return { data };
  }
}
