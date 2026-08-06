import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { AttendanceQrTokenRepository } from "./attendance-qr-token.repository";

/** "QR attendance" catalog gap closure — admin-managed tokens, one per location/kiosk, printed/displayed for employees to scan. */
@Injectable()
export class AttendanceQrTokenService {
  constructor(
    private readonly repository: AttendanceQrTokenRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(label: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, label);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async setActive(id: string, isActive: boolean) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.setActive(tenantId, id, isActive);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
