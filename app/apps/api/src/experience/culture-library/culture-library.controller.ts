import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateCultureLibraryItemDto } from "./dto/create-culture-library-item.dto";
import { CultureLibraryService } from "./culture-library.service";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Browsing is open to every employee; publishing is admin-only. */
@Controller("experience/culture-library")
export class CultureLibraryController {
  constructor(private readonly service: CultureLibraryService) {}

  @Get()
  async list(@Query("category", new StrictStringPipe({ field: "category", optional: true, maxLength: 60 })) category?: string) {
    return { data: await this.service.list(category) };
  }

  @Post()
  @HttpCode(201)
  @Roles("org_admin", "hr_ops")
  async create(@Body() dto: CreateCultureLibraryItemDto) {
    return { data: await this.service.create(dto) };
  }

  @Delete(":id")
  @HttpCode(200)
  @Roles("org_admin", "hr_ops")
  async remove(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.remove(id);
    return { data: { deleted: true } };
  }
}
