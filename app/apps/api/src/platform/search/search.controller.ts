import { Controller, Get, Query } from "@nestjs/common";
import { SearchService } from "./search.service";

/** HTTP only — no business logic. "Search engine" catalog gap closure. */
@Controller("platform/search")
export class SearchController {
  constructor(private readonly service: SearchService) {}

  @Get()
  async search(@Query("q") q?: string) {
    const data = await this.service.search(q);
    return { data };
  }
}
