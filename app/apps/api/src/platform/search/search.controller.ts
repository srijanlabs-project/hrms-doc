import { Controller, Get, Query } from "@nestjs/common";
import { StrictStringPipe } from "../../common/pipes/strict-pipes";
import { SearchService } from "./search.service";

/** HTTP only — no business logic. "Search engine" catalog gap closure. */
@Controller("platform/search")
export class SearchController {
  constructor(private readonly service: SearchService) {}

  @Get()
  async search(@Query("q", new StrictStringPipe({ optional: true, field: "q", maxLength: 100 })) q?: string) {
    const data = await this.service.search(q);
    return { data };
  }
}
