import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { ValidationAppError } from "../errors/errors";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateLocaleDto } from "./dto/create-locale.dto";
import { UpsertTranslationStringDto } from "./dto/upsert-translation-string.dto";
import { LocalizationService, MAX_IMPORT_BYTES, type TranslationFormat } from "./localization.service";

import { StrictStringPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";
function parseFormat(value: string | undefined): TranslationFormat | undefined {
  if (value === undefined || value === "") return undefined;
  if (value === "csv" || value === "json") return value;
  throw new ValidationAppError([{ field: "format", code: "INVALID", message: "format must be csv or json." }]);
}

/** "Localization engine" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin")
@Controller("administration/localization")
export class LocalizationController {
  constructor(private readonly service: LocalizationService) {}

  @Post("locales")
  @HttpCode(201)
  async createLocale(@Body() dto: CreateLocaleDto) {
    return { data: await this.service.createLocale(dto) };
  }

  @Get("locales")
  async listLocales() {
    return { data: await this.service.listLocales() };
  }

  @Get("strings")
  async listTranslations(@Query("localeId", new StrictUuidPipe({ field: "localeId" })) localeId: string, @Query("namespace", new StrictStringPipe({ field: "namespace", optional: true, maxLength: 100 })) namespace?: string) {
    return { data: await this.service.listTranslations(localeId, namespace) };
  }

  @Post("strings")
  @HttpCode(200)
  async upsertTranslation(@Body() dto: UpsertTranslationStringDto) {
    return { data: await this.service.upsertTranslation(dto) };
  }

  @Delete("strings/:id")
  @HttpCode(200)
  async deleteTranslation(@Param("id", ParseUUIDPipe) id: string) {
    return { data: await this.service.deleteTranslation(id) };
  }

  /** Same-origin download link: GET /administration/localization/strings/export?localeId=...&format=csv|json */
  @Get("strings/export")
  async exportTranslations(@Query("localeId", ParseUUIDPipe) localeId: string, @Query("format", new StrictStringPipe({ field: "format", optional: true, maxLength: 20 })) format: string | undefined, @Res() res: Response) {
    const { filename, contentType, body } = await this.service.exportTranslations(localeId, parseFormat(format) ?? "csv");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(body);
  }

  /** Multipart upload (field "file", .csv or .json, max 2 MB / 5000 strings). `dryRun=true` validates and counts without writing. */
  @Post("strings/import")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_IMPORT_BYTES, files: 1, fields: 10, parts: 15 } }))
  async importTranslations(
    @Query("localeId", ParseUUIDPipe) localeId: string,
    @Query("dryRun", new StrictStringPipe({ field: "dryRun", optional: true, maxLength: 10 })) dryRun: string | undefined,
    @Query("format", new StrictStringPipe({ field: "format", optional: true, maxLength: 20 })) format: string | undefined,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new ValidationAppError([{ field: "file", code: "REQUIRED", message: "A .csv or .json file is required." }]);
    }
    return { data: await this.service.importTranslations(localeId, file, { dryRun: dryRun === "true", format: parseFormat(format) }) };
  }
}
