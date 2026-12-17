import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ValidationAppError } from "../../platform/errors/errors";
import { ExcelService } from "../../platform/excel/excel.service";
import { CompanySetupService } from "./company-setup.service";
import {
  SetupEmployeesDto,
  SetupManagersDto,
  SetupSalaryDto,
  SetupStructureDto,
} from "./dto/setup-steps.dto";
import { EMPLOYEES_COLUMNS, MANAGERS_COLUMNS, SALARY_COLUMNS, STRUCTURE_SHEETS } from "./dto/setup-steps.columns";

import { StrictStringPipe } from "../../common/pipes/strict-pipes";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const STEPS = ["structure", "employees", "managers", "salary"] as const;
type Step = (typeof STEPS)[number];

function assertStep(step: string): asserts step is Step {
  if (!STEPS.includes(step as Step)) {
    throw new ValidationAppError([{ field: "step", code: "INVALID_STEP", message: `step must be one of: ${STEPS.join(", ")}` }]);
  }
}

/** HTTP only — no business logic. Each step is its own endpoint so a migration commits one stage at a time and can be verified in between. */
@Roles("org_admin", "hr_ops")
@Controller("implementation/company-setup")
export class CompanySetupController {
  constructor(
    private readonly service: CompanySetupService,
    private readonly excelService: ExcelService,
  ) {}

  @Get("status")
  async status() {
    const data = await this.service.status();
    return { data };
  }

  @Post("structure")
  @HttpCode(200)
  async structure(@Body() dto: SetupStructureDto) {
    const data = await this.service.applyStructure(dto);
    return { data };
  }

  @Post("employees")
  @HttpCode(200)
  async employees(@Body() dto: SetupEmployeesDto) {
    const data = await this.service.applyEmployees(dto);
    return { data };
  }

  @Post("managers")
  @HttpCode(200)
  async managers(@Body() dto: SetupManagersDto) {
    const data = await this.service.applyManagers(dto);
    return { data };
  }

  @Post("salary")
  @HttpCode(200)
  async salary(@Body() dto: SetupSalaryDto) {
    const data = await this.service.applySalary(dto);
    return { data };
  }

  /** "All upload" gap closure — a real .xlsx template per step, not JSON-paste. Structure is a 3-sheet workbook. */
  @Get(":step/template")
  async downloadTemplate(@Param("step") step: string, @Res() res: Response) {
    assertStep(step);
    const buffer =
      step === "structure"
        ? await this.excelService.generateMultiSheetTemplate(STRUCTURE_SHEETS)
        : await this.excelService.generateTemplate({ sheetName: step, columns: this.columnsFor(step) });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="company-setup-${step}-template.xlsx"`);
    res.send(buffer);
  }

  /** "All upload" gap closure — parses the uploaded .xlsx into the exact shape each apply*() method already expects. */
  @Post(":step/upload")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20, parts: 25 } }))
  async upload(
    @Param("step") step: string,
    @Query("dryRun", new StrictStringPipe({ field: "dryRun", optional: true, maxLength: 10 })) dryRun: string | undefined,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    assertStep(step);
    if (!file) {
      throw new ValidationAppError([{ field: "file", code: "REQUIRED", message: "A .xlsx file is required." }]);
    }
    const isDryRun = dryRun === "true";

    if (step === "structure") {
      const sheets = await this.excelService.parseWorkbook(file.buffer, STRUCTURE_SHEETS);
      const data = await this.service.applyStructure({
        dryRun: isDryRun,
        departments: sheets.Departments as unknown as SetupStructureDto["departments"],
        designations: sheets.Designations as unknown as SetupStructureDto["designations"],
        grades: sheets.Grades as unknown as SetupStructureDto["grades"],
      });
      return { data };
    }

    const rows = await this.excelService.parseSheet(file.buffer, this.columnsFor(step));
    if (step === "employees") {
      return {
        data: await this.service.applyEmployees({ dryRun: isDryRun, employees: rows as unknown as SetupEmployeesDto["employees"] }),
      };
    }
    if (step === "managers") {
      return {
        data: await this.service.applyManagers({ dryRun: isDryRun, mappings: rows as unknown as SetupManagersDto["mappings"] }),
      };
    }
    return {
      data: await this.service.applySalary({ dryRun: isDryRun, salaries: rows as unknown as SetupSalaryDto["salaries"] }),
    };
  }

  private columnsFor(step: Exclude<Step, "structure">) {
    if (step === "employees") return EMPLOYEES_COLUMNS;
    if (step === "managers") return MANAGERS_COLUMNS;
    return SALARY_COLUMNS;
  }
}
