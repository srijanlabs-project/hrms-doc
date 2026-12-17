import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ValidationAppError } from "../../platform/errors/errors";
import { ExcelService } from "../../platform/excel/excel.service";
import { BulkImportEmployeesDto } from "./dto/bulk-import-employees.dto";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { EMPLOYEE_IMPORT_COLUMNS } from "./dto/employee-import.columns";
import { SeparateEmployeeDto } from "./dto/separate-employee.dto";
import { UpdateOrgAssignmentDto } from "./dto/update-org-assignment.dto";
import { EmployeeService } from "./employee.service";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** HTTP only — no business logic. Spec: 08-submodule-specifications/02-people-management/01-employee-master.md */
@Controller("people/employees")
export class EmployeeController {
  constructor(
    private readonly service: EmployeeService,
    private readonly excelService: ExcelService,
  ) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Get(":id")
  async get(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.get(id);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateEmployeeDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post("bulk")
  @HttpCode(200)
  async bulkCreate(@Body() dto: BulkImportEmployeesDto) {
    const data = await this.service.bulkCreate(dto.rows, dto.dryRun ?? false);
    return { data };
  }

  /** "All upload" gap closure — a real .xlsx template, not CSV-paste. */
  @Roles("org_admin", "hr_ops")
  @Get("bulk/template")
  async downloadBulkTemplate(@Res() res: Response) {
    const buffer = await this.excelService.generateTemplate({ sheetName: "Employees", columns: EMPLOYEE_IMPORT_COLUMNS });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="employee-bulk-import-template.xlsx"');
    res.send(buffer);
  }

  /** "All upload" gap closure — parses the uploaded .xlsx into rows, then runs the exact same bulkCreate() the JSON-body endpoint above uses. */
  @Roles("org_admin", "hr_ops")
  @Post("bulk/upload")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20, parts: 25 } }))
  async uploadBulk(@Query("dryRun", new StrictStringPipe({ field: "dryRun", optional: true, maxLength: 10 })) dryRun: string | undefined, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) {
      throw new ValidationAppError([{ field: "file", code: "REQUIRED", message: "A .xlsx file is required." }]);
    }
    const rows = await this.excelService.parseSheet(file.buffer, EMPLOYEE_IMPORT_COLUMNS);
    const data = await this.service.bulkCreate(rows, dryRun === "true");
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/org-assignment")
  @HttpCode(200)
  async updateOrgAssignment(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateOrgAssignmentDto) {
    const data = await this.service.updateOrgAssignment(id, dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/separate")
  @HttpCode(200)
  async separate(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: SeparateEmployeeDto) {
    const data = await this.service.separate(id, dto);
    return { data };
  }
}
