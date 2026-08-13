import { Global, Module } from "@nestjs/common";
import { SearchController } from "./search.controller";
import { SearchRepository } from "./search.repository";
import { SearchService } from "./search.service";

/** Foundation & Platform — Search Engine. Global so any module can inject SearchService without re-importing it, matching AuditModule/PrismaModule. */
@Global()
@Module({
  controllers: [SearchController],
  providers: [SearchService, SearchRepository],
  exports: [SearchService],
})
export class SearchModule {}
