import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ValidationAppError } from "../../platform/errors/errors";
import { ExcelService } from "../../platform/excel/excel.service";
import { CreateImportBatchDto } from "./dto/create-import-batch.dto";
import { IMPORTABLE_ENTITY_TYPES, ImportEngineService, type ImportableEntityType } from "./import-engine.service";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function assertEntityType(entityType: string): asserts entityType is ImportableEntityType {
  if (!IMPORTABLE_ENTITY_TYPES.includes(entityType as ImportableEntityType)) {
    throw new ValidationAppError([
      { field: "entityType", code: "INVALID_ENTITY_TYPE", message: `entityType must be one of: ${IMPORTABLE_ENTITY_TYPES.join(", ")}` },
    ]);
  }
}

/** W0·E31 Implementation and Migration — configurable multi-module data import. */
@Roles("org_admin", "hr_ops")
@Controller("implementation/import-batches")
export class ImportBatchController {
  constructor(
    private readonly service: ImportEngineService,
    private readonly excelService: ExcelService,
  ) {}

  @Post()
  async run(@Body() dto: CreateImportBatchDto) {
    return { data: await this.service.processRows(dto.entityType, dto.rows, dto.dryRun ?? false) };
  }

  /** "All upload" gap closure — a real .xlsx template, not JSON-paste. */
  @Get("template")
  async downloadTemplate(@Query("entityType", new StrictStringPipe({ field: "entityType", maxLength: 60 })) entityType: string, @Res() res: Response) {
    assertEntityType(entityType);
    const columns = this.service.getColumns(entityType);
    const buffer = await this.excelService.generateTemplate({ sheetName: entityType, columns });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${entityType.toLowerCase()}-import-template.xlsx"`);
    res.send(buffer);
  }

  /** "All upload" gap closure — parses the uploaded .xlsx into rows, then runs the exact same processRows() the JSON-body endpoint above uses. */
  @Post("upload")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20, parts: 25 } }))
  async upload(
    @Query("entityType", new StrictStringPipe({ field: "entityType", maxLength: 60 })) entityType: string,
    @Query("dryRun", new StrictStringPipe({ field: "dryRun", optional: true, maxLength: 10 })) dryRun: string | undefined,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    assertEntityType(entityType);
    if (!file) {
      throw new ValidationAppError([{ field: "file", code: "REQUIRED", message: "A .xlsx file is required." }]);
    }
    const columns = this.service.getColumns(entityType);
    const rows = await this.excelService.parseSheet(file.buffer, columns);
    return { data: await this.service.processRows(entityType, rows, dryRun === "true") };
  }

  @Get()
  async list() {
    return { data: await this.service.listBatches() };
  }

  @Get(":id")
  async get(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.getBatch(id) };
  }

  @Post(":id/rollback")
  async rollback(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.rollback(id) };
  }
}
