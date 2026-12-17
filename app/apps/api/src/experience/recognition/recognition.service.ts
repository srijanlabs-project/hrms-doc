import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotificationService } from "../../notifications/notification.service";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import type { GiveRecognitionDto } from "./dto/give-recognition.dto";
import { RecognitionRepository } from "./recognition.repository";

const DEFAULT_POINTS = 10;
export const MAX_PEER_RECOGNITIONS_PER_DAY = 5;
export const MAX_PEER_RECOGNITIONS_PER_RECIPIENT_PER_DAY = 1;

/**
 * v1 slice — see schema.prisma's Recognition comment. Peer-to-peer only, no
 * manager/admin approval workflow (no abuse signal yet to justify one). No
 * redemption catalog — points is a running counter, not "rewards".
 */
@Injectable()
export class RecognitionService {
  constructor(
    private readonly repository: RecognitionRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly notificationService: NotificationService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
  ) {}

  async give(dto: GiveRecognitionDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();

    if (dto.toEmployeeId === employee.id) {
      throw new ValidationAppError([{ field: "toEmployeeId", code: "SELF_RECOGNITION", message: "You cannot recognize yourself." }]);
    }

    const recipient = await this.employeeRepository.findById(tenantId, dto.toEmployeeId);
    if (!recipient) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Recipient employee not found.");
    }

    // Points feed the reward catalog, so unmetered peer recognition would let two colleagues mint redeemable
    // points forever. Peers are rate-limited; HR (who can grant custom points anyway) is not.
    const isHr = this.requestContext.roles.some((r) => r === "org_admin" || r === "hr_ops");
    if (!isHr) {
      const since = new Date(Date.now() - 24 * 3_600_000);
      const [today, toSame] = await Promise.all([
        this.repository.countGivenSince(tenantId, employee.id, since),
        this.repository.countGivenSince(tenantId, employee.id, since, dto.toEmployeeId),
      ]);
      if (today >= MAX_PEER_RECOGNITIONS_PER_DAY || toSame >= MAX_PEER_RECOGNITIONS_PER_RECIPIENT_PER_DAY) {
        throw new AppError({
          errorRef: "ERR-RECOGNITION-001",
          code: "RECOGNITION-001",
          category: "rate-limit",
          severity: "low",
          httpStatus: 429,
          message: "You have reached the daily recognition limit. Please try again tomorrow.",
          retryable: true,
          tenantSafe: true,
          objectRef: "OBJ-RECOGNITION",
        });
      }
    }

    const recognition = await this.repository.create(tenantId, {
      fromEmployeeId: employee.id,
      toEmployeeId: dto.toEmployeeId,
      value: dto.value,
      message: dto.message,
      // Peers always award the standard amount; only HR may grant a custom number of points (otherwise anyone could mint reward points).
      points: isHr ? (dto.points ?? DEFAULT_POINTS) : DEFAULT_POINTS,
    });

    const recipientUser = await this.authRepository.findUserByEmployeeId(tenantId, dto.toEmployeeId);
    if (recipientUser) {
      await this.notificationService.notify(tenantId, recipientUser.id, {
        type: "experience.recognition.created",
        title: "You've been recognized!",
        body: `${employee.legalName} recognized you for ${dto.value}: "${dto.message}"`,
        linkPath: "/experience",
      });
    }

    return recognition;
  }

  async feed() {
    const { tenantId } = await this.currentEmployee.resolve();
    return this.repository.findFeed(tenantId);
  }

  async listReceivedByMe() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findReceivedByEmployee(tenantId, employee.id);
  }

  async listGivenByMe() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findGivenByEmployee(tenantId, employee.id);
  }
}
