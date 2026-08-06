import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateCultureLibraryItemDto } from "./dto/create-culture-library-item.dto";
import { CultureLibraryService } from "./culture-library.service";

/** HTTP only — no business logic. Browsing is open to every employee; publishing is admin-only. */
@Controller("experience/culture-library")
export class CultureLibraryController {
  constructor(private readonly service: CultureLibraryService) {}

  @Get()
  async list(@Query("category") category?: string) {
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
  async remove(@Param("id") id: string) {
    await this.service.remove(id);
    return { data: { deleted: true } };
  }
}
