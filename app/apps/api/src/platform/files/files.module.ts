import { Module } from "@nestjs/common";
import { FileStorageService } from "./file-storage.service";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { FileAccessService } from "./file-access.service";
import { StoredFileRepository } from "./stored-file.repository";

/** Foundation & Platform (E00) — File Storage engine. */
@Module({
  controllers: [FilesController],
  providers: [FilesService, FileStorageService, StoredFileRepository, FileAccessService],
  exports: [FilesService, FileStorageService, StoredFileRepository],
})
export class FilesModule {}
