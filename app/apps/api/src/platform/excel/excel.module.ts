import { Module } from "@nestjs/common";
import { ExcelService } from "./excel.service";

/** Shared xlsx template-generation + parsing engine, used by every bulk-import feature. No controllers of its own. */
@Module({
  providers: [ExcelService],
  exports: [ExcelService],
})
export class ExcelModule {}
