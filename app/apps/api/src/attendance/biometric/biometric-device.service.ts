import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { BiometricDevice } from "@prisma/client";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { BiometricRepository } from "./biometric.repository";
import type { CreateBiometricDeviceDto, UpdateBiometricDeviceDto } from "./dto/biometric-device.dto";

export const hashDeviceSecret = (secret: string) => createHash("sha256").update(secret).digest("hex");
const newSecret = () => randomBytes(24).toString("base64url");

type PublicDevice = Omit<BiometricDevice, "secretHash">;
const toPublic = ({ secretHash: _secretHash, ...rest }: BiometricDevice): PublicDevice => rest;

/**
 * Admin side of the device registry. The device secret is shown exactly once
 * (at creation / rotation) and only its hash is stored. Devices push to the
 * cloud — the secret goes in the device's HTTP-listening URL as `?key=`.
 */
@Injectable()
export class BiometricDeviceService {
  constructor(
    private readonly repository: BiometricRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateBiometricDeviceDto) {
    const tenantId = this.tenantId();
    const secret = newSecret();
    const device = await this.repository.createDevice(tenantId, {
      name: dto.name,
      vendor: dto.vendor,
      serialNumber: dto.serialNumber,
      geoFenceId: dto.geoFenceId,
      defaultDirection: dto.defaultDirection ?? "Auto",
      secretHash: hashDeviceSecret(secret),
    });
    return { device: toPublic(device), secret, ingestUrl: await this.ingestPath(tenantId, device.id, secret) };
  }

  async list() {
    const devices = await this.repository.findDevices(this.tenantId());
    return devices.map(({ secretHash: _secretHash, ...rest }) => rest);
  }

  async update(id: string, dto: UpdateBiometricDeviceDto) {
    const tenantId = this.tenantId();
    await this.requireDevice(tenantId, id);
    return toPublic(await this.repository.updateDevice(tenantId, id, dto));
  }

  async rotateSecret(id: string) {
    const tenantId = this.tenantId();
    await this.requireDevice(tenantId, id);
    const secret = newSecret();
    await this.repository.updateDevice(tenantId, id, { secretHash: hashDeviceSecret(secret) });
    return { secret, ingestUrl: await this.ingestPath(tenantId, id, secret) };
  }

  listEvents(opts: { deviceId?: string; status?: string }) {
    return this.repository.listEvents(this.tenantId(), opts);
  }

  private async ingestPath(tenantId: string, deviceId: string, secret: string): Promise<string> {
    const tenant = await this.repository.findTenantById(tenantId);
    return `/api/v1/attendance/biometric/ingest/${tenant?.code}/${deviceId}?key=${secret}`;
  }

  private async requireDevice(tenantId: string, id: string) {
    const device = await this.repository.findDeviceById(tenantId, id);
    if (!device) throw new NotFoundAppError("OBJ-BIOMETRIC-DEVICE", "Biometric device not found.");
    return device;
  }

  private tenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) throw new AuthenticationAppError(this.requestContext.correlationId);
    return tenantId;
  }
}
