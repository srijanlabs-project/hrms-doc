import { Module } from "@nestjs/common";
import { FilesModule } from "../platform/files/files.module";
import { BackupController } from "./backup/backup.controller";
import { BackupRepository } from "./backup/backup.repository";
import { BackupService } from "./backup/backup.service";
import { DisasterRecoveryPlanController } from "./disaster-recovery/disaster-recovery-plan.controller";
import { DisasterRecoveryPlanRepository } from "./disaster-recovery/disaster-recovery-plan.repository";
import { DisasterRecoveryPlanService } from "./disaster-recovery/disaster-recovery-plan.service";
import { ReleaseRecordController } from "./release/release-record.controller";
import { ReleaseRecordRepository } from "./release/release-record.repository";
import { ReleaseRecordService } from "./release/release-record.service";
import { MonitoringController } from "./monitoring/monitoring.controller";
import { MonitoringRepository } from "./monitoring/monitoring.repository";
import { MonitoringService } from "./monitoring/monitoring.service";

/**
 * W0·E30 DevOps and Operations. FilesModule import gives BackupService the
 * FileStorageService/StoredFileRepository it needs to write and register
 * snapshot files. Monitoring is covered by platform/health.controller.ts's
 * live readiness check; ReleaseRecord adds the deploy ledger half of
 * "Monitoring + Release management". DisasterRecoveryPlan closes the
 * "Disaster-recovery readiness" catalog gap — planning/readiness tracking,
 * not a real automated failover mechanism.
 */
@Module({
  imports: [FilesModule],
  controllers: [BackupController, ReleaseRecordController, DisasterRecoveryPlanController, MonitoringController],
  providers: [
    BackupService,
    BackupRepository,
    ReleaseRecordRepository,
    ReleaseRecordService,
    DisasterRecoveryPlanRepository,
    DisasterRecoveryPlanService,
    MonitoringRepository,
    MonitoringService,
  ],
})
export class OpsModule {}
