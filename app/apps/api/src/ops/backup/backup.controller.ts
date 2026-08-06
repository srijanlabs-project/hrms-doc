import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { BackupService } from "./backup.service";
import { ExecuteRestoreDto } from "./dto/execute-restore.dto";

/** W0·E30 DevOps and Operations — admin-facing backup console. */
@Roles("org_admin", "hr_ops")
@Controller("ops/backups")
export class BackupController {
  constructor(private readonly service: BackupService) {}

  @Post()
  async runNow() {
    return { data: await this.service.runNow() };
  }

  @Get()
  async list() {
    return { data: await this.service.listRecords() };
  }

  @Get(":id/preview")
  async preview(@Param("id") id: string) {
    return { data: await this.service.previewRestore(id) };
  }

  /** Destructive — restricted to org_admin, not hr_ops (the class-level default). */
  @Roles("org_admin")
  @Post(":id/restore")
  @HttpCode(201)
  async restore(@Param("id") id: string, @Body() dto: ExecuteRestoreDto) {
    return { data: await this.service.executeRestore(id, dto.reason) };
  }

  @Get("restore-logs")
  async listRestoreLogs() {
    return { data: await this.service.listRestoreLogs() };
  }
}
