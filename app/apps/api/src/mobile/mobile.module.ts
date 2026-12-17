import { Module } from "@nestjs/common";
import { AttendanceModule } from "../attendance/attendance.module";
import { AuthRepository } from "../auth/auth.repository";
import { ExpenseModule } from "../expense/expense.module";
import { LeaveModule } from "../leave/leave.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PeopleModule } from "../people/people.module";
import { TravelModule } from "../travel/travel.module";
import { MobileController } from "./mobile.controller";
import { MobileRepository } from "./mobile.repository";
import { EligibleDelegatesService } from "./requests/eligible-delegates.service";
import { AssetRequestService } from "./requests/asset-request.service";
import { MobileRequestsController } from "./requests/requests.controller";
import { ResignationService } from "./requests/resignation.service";
import { MobileService } from "./mobile.service";

/** Backend-for-the-app: bootstrap, sync (Google-free push substitute) and device registry. */
@Module({
  imports: [PeopleModule, AttendanceModule, LeaveModule, ExpenseModule, TravelModule, NotificationsModule],
  controllers: [MobileController, MobileRequestsController],
  providers: [MobileService, MobileRepository, AuthRepository, ResignationService, AssetRequestService, EligibleDelegatesService],
})
export class MobileModule {}
