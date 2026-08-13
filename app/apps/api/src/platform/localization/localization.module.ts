import { Global, Module } from "@nestjs/common";
import { LocalizationController } from "./localization.controller";
import { LocalizationRepository } from "./localization.repository";
import { LocalizationService } from "./localization.service";

/** Foundation & Platform — Localization engine. Global so any module can inject LocalizationService without re-importing it, matching AuditModule/SearchModule. */
@Global()
@Module({
  controllers: [LocalizationController],
  providers: [LocalizationService, LocalizationRepository],
  exports: [LocalizationService],
})
export class LocalizationModule {}
