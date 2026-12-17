import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../errors/errors";
import { checkUpload } from "./file-policy";
import { FileAccessService } from "./file-access.service";
import { FileStorageService } from "./file-storage.service";
import { StoredFileRepository } from "./stored-file.repository";

export interface UploadableFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/**
 * File Storage engine service. Any module that needs a real upload (rather
 * than a bare reference URL) calls upload() and stores the returned id as a
 * foreign key — see EmployeeDocument.fileId / IdentityDocument.fileId for the
 * first consumers.
 */
@Injectable()
export class FilesService {
  constructor(
    private readonly repository: StoredFileRepository,
    private readonly storage: FileStorageService,
    private readonly requestContext: RequestContextService,
    private readonly access: FileAccessService,
  ) {}

  async upload(file: UploadableFile) {
    const { tenantId, userId } = this.requireAuthenticated();
    const check = checkUpload(file.mimetype, file.buffer);
    if (!check.ok) {
      throw new ValidationAppError([{ field: "file", code: "FILE_TYPE_NOT_ALLOWED", message: check.message }]);
    }
    const originalName = (file.originalname ?? "file").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) || "file";
    const storageKey = await this.storage.save(tenantId, file.buffer, originalName);
    return this.repository.create(tenantId, {
      originalName,
      mimeType: check.mimeType,
      sizeBytes: file.buffer.length,
      storageKey,
      uploadedByUserId: userId,
    });
  }

  async getForDownload(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const file = await this.repository.findById(tenantId, id);
    // Same answer for "doesn't exist" and "not yours", so file ids can't be probed.
    if (!file || !(await this.access.canView(tenantId, userId, id))) {
      throw new NotFoundAppError("OBJ-FILE", "File not found.");
    }
    return { file, stream: this.storage.readStream(file.storageKey) };
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
