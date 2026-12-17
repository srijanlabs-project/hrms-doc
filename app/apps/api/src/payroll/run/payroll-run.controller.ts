import { Body, Controller, Get, HttpCode, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { RequiresPermission } from "../../auth/decorators/requires-permission.decorator";
import { Roles } from "../../auth/decorators/roles.decorator";
import { PayrollDocumentService } from "../document/payroll-document.service";
import { FinanceExportService } from "../finance-export/finance-export.service";
import { CreatePayrollRunDto } from "./dto/create-payroll-run.dto";
import { PayrollRunService } from "./payroll-run.service";
import { PayrollValidationService } from "./payroll-validation.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/09-payroll/05-payroll-processing.md */
@Controller("payroll/runs")
@Roles("org_admin", "hr_ops")
export class PayrollRunController {
  constructor(
    private readonly service: PayrollRunService,
    private readonly financeExportService: FinanceExportService,
    private readonly payrollDocumentService: PayrollDocumentService,
    private readonly validationService: PayrollValidationService,
  ) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Get(":id")
  async getById(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.getById(id);
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreatePayrollRunDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/process")
  @HttpCode(200)
  async process(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.process(id);
    return { data };
  }

  /**
   * "Permissions enforcement" catalog gap closure demonstration —
   * "payroll.run.approve" is additionally checked against whichever roles
   * are linked to it in the tenant's PermissionDefinition/
   * RoleDefinitionPermission catalog, on top of the existing @Roles() check
   * above. Fails OPEN (unchanged behavior) for any tenant that hasn't
   * defined this permission code at all — see
   * RoleCatalogRepository.hasPermission()'s doc comment. Once an admin
   * creates the "payroll.run.approve" PermissionDefinition and links it to
   * specific roles, this route genuinely starts requiring that link.
   */
  @Post(":id/approve")
  @RequiresPermission("payroll.run.approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.approve(id);
    return { data };
  }

  /** "Payroll validation" catalog gap closure. */
  @Get(":id/validation")
  async getValidation(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.validationService.validateRun(id);
    return { data };
  }

  @Post(":id/close")
  @HttpCode(200)
  async close(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.close(id);
    return { data };
  }

  /** Spec: 08-submodule-specifications/27-integration-platform/05-finance-systems-integration.md */
  @Get(":id/bank-file")
  @RequiresPermission("payroll.bank-file.generate")
  async bankFile(@Param("id", new StrictUuidPipe()) id: string, @Res() res: Response) {
    const { filename, csv, missingBankAccountCount } = await this.financeExportService.generateBankFile(id);
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("X-Missing-Bank-Account-Count", String(missingBankAccountCount));
    res.send(csv);
  }

  /** Per-employee salary advice letter — distinct from the bulk bank-file export above. */
  @Post(":id/employees/:employeeId/bank-advice")
  @HttpCode(201)
  async bankAdvice(@Param("id", new StrictUuidPipe()) id: string, @Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.payrollDocumentService.generateBankAdvice(id, employeeId);
    return { data };
  }
}
