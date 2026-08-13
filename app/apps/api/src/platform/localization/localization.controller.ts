import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateLocaleDto } from "./dto/create-locale.dto";
import { UpsertTranslationStringDto } from "./dto/upsert-translation-string.dto";
import { LocalizationService } from "./localization.service";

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
  async listTranslations(@Query("localeId") localeId: string, @Query("namespace") namespace?: string) {
    return { data: await this.service.listTranslations(localeId, namespace) };
  }

  @Post("strings")
  @HttpCode(200)
  async upsertTranslation(@Body() dto: UpsertTranslationStringDto) {
    return { data: await this.service.upsertTranslation(dto) };
  }
}
