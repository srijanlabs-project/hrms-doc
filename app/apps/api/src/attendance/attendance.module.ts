import { Module } from "@nestjs/common";
import { AuthRepository } from "../auth/auth.repository";
import { NotificationsModule } from "../notifications/notifications.module";
import { PeopleModule } from "../people/people.module";
import { FlexRepository } from "../workforce/flex/flex.repository";
import { AttendanceController } from "./attendance.controller";
import { AttendanceRepository } from "./attendance.repository";
import { AttendanceService } from "./attendance.service";
import { BiometricAdapterRegistry } from "./biometric/biometric-adapter.registry";
import { BiometricDeviceService } from "./biometric/biometric-device.service";
import { BiometricIngestService } from "./biometric/biometric-ingest.service";
import { BiometricDeviceController, BiometricIngestController } from "./biometric/biometric.controller";
import { BiometricRepository } from "./biometric/biometric.repository";
import { GenericAdapter } from "./biometric/generic.adapter";
import { HikvisionAdapter } from "./biometric/hikvision.adapter";
import { FieldVisitController } from "./field-visit/field-visit.controller";
import { FieldVisitService } from "./field-visit/field-visit.service";
import { RegularizationController } from "./regularization/regularization.controller";
import { RegularizationRepository } from "./regularization/regularization.repository";
import { RegularizationService } from "./regularization/regularization.service";
import { GeofenceController } from "./geofence/geofence.controller";
import { GeofenceRepository } from "./geofence/geofence.repository";
import { GeofenceService } from "./geofence/geofence.service";
import { AttendancePunchRepository } from "./punch/attendance-punch.repository";
import { MobilePunchService } from "./punch/mobile-punch.service";
import { PunchController } from "./punch/punch.controller";
import { PunchRecorderService } from "./punch/punch-recorder.service";
import { AttendanceQrTokenController } from "./qr/attendance-qr-token.controller";
import { AttendanceQrTokenRepository } from "./qr/attendance-qr-token.repository";
import { AttendanceQrTokenService } from "./qr/attendance-qr-token.service";

/**
 * Attendance module, Phase 5 — docs/08-submodule-specifications/07-workforce-management/01-attendance.md.
 * FlexRepository is declared directly here (not imported via WorkforceModule)
 * to avoid a module cycle — WorkforceModule imports PayrollModule, which
 * already imports this module for payable-days calculation.
 */
@Module({
  imports: [PeopleModule, NotificationsModule],
  controllers: [
    AttendanceController,
    AttendanceQrTokenController,
    PunchController,
    GeofenceController,
    BiometricDeviceController,
    BiometricIngestController,
    RegularizationController,
    FieldVisitController,
  ],
  providers: [
    AttendanceService,
    AttendanceRepository,
    FlexRepository,
    AttendanceQrTokenRepository,
    AttendanceQrTokenService,
    AttendancePunchRepository,
    PunchRecorderService,
    MobilePunchService,
    GeofenceRepository,
    GeofenceService,
    BiometricRepository,
    BiometricDeviceService,
    BiometricIngestService,
    BiometricAdapterRegistry,
    HikvisionAdapter,
    GenericAdapter,
    AuthRepository,
    RegularizationRepository,
    RegularizationService,
    FieldVisitService,
  ],
  exports: [AttendanceRepository, AttendanceService, MobilePunchService, GeofenceRepository],
})
export class AttendanceModule {}
