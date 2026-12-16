import { Module } from "@nestjs/common";
import { AttendanceModule } from "../attendance/attendance.module";
import { AuthRepository } from "../auth/auth.repository";
import { ExpenseModule } from "../expense/expense.module";
import { LeaveModule } from "../leave/leave.module";
import { PeopleModule } from "../people/people.module";
import { TravelModule } from "../travel/travel.module";
import { MobileController } from "./mobile.controller";
import { MobileRepository } from "./mobile.repository";
import { MobileService } from "./mobile.service";

/** Backend-for-the-app: bootstrap, sync (Google-free push substitute) and device registry. */
@Module({
  imports: [PeopleModule, AttendanceModule, LeaveModule, ExpenseModule, TravelModule],
  controllers: [MobileController],
  providers: [MobileService, MobileRepository, AuthRepository],
})
export class MobileModule {}
