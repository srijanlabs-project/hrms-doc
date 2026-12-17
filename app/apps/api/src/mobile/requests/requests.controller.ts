import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { EligibleDelegatesService } from "./eligible-delegates.service";
import { AssetRequestService } from "./asset-request.service";
import { CreateAssetRequestDto, DecideAssetRequestDto } from "./asset-request.dto";
import { DecideResignationDto, SubmitResignationDto } from "./resignation.dto";
import { ResignationService } from "./resignation.service";

import { StrictStringPipe } from "../../common/pipes/strict-pipes";
/** HTTP only — no business logic. Employee self-service requests the mobile app files (resignation, asset desk). */
@Controller()
export class MobileRequestsController {
  constructor(
    private readonly resignations: ResignationService,
    private readonly assets: AssetRequestService,
    private readonly delegates: EligibleDelegatesService,
  ) {}

  /** People an employee may delegate approvals to — id + display name only. */
  @Get("delegations/eligible-delegates")
  async eligibleDelegates() {
    return { data: await this.delegates.list() };
  }

  @Get("exit/resignation/my")
  async myResignation() {
    return { data: await this.resignations.mine() };
  }

  @Post("exit/resignation")
  @HttpCode(201)
  async submitResignation(@Body() dto: SubmitResignationDto) {
    return { data: await this.resignations.submit(dto) };
  }

  @Post("exit/resignation/:id/withdraw")
  @HttpCode(200)
  async withdraw(@Param("id", ParseUUIDPipe) id: string) {
    return { data: await this.resignations.withdraw(id) };
  }

  @Get("exit/resignation/team")
  async teamResignations(@Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    return { data: await this.resignations.team(status) };
  }

  @Post("exit/resignation/:id/approve")
  @HttpCode(200)
  async approveResignation(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideResignationDto) {
    return { data: await this.resignations.decide(id, "Approved", dto) };
  }

  @Post("exit/resignation/:id/reject")
  @HttpCode(200)
  async rejectResignation(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideResignationDto) {
    return { data: await this.resignations.decide(id, "Rejected", dto) };
  }

  @Post("assets/requests")
  @HttpCode(201)
  async createAssetRequest(@Body() dto: CreateAssetRequestDto) {
    return { data: await this.assets.create(dto) };
  }

  @Get("assets/requests/my")
  async myAssetRequests() {
    return { data: await this.assets.mine() };
  }

  @Post("assets/requests/:id/cancel")
  @HttpCode(200)
  async cancelAssetRequest(@Param("id", ParseUUIDPipe) id: string) {
    return { data: await this.assets.cancel(id) };
  }

  @Get("assets/requests/queue")
  async assetQueue(@Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    return { data: await this.assets.queue(status) };
  }

  @Post("assets/requests/:id/approve")
  @HttpCode(200)
  async approveAsset(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideAssetRequestDto) {
    return { data: await this.assets.decide(id, "Approved", dto.note) };
  }

  @Post("assets/requests/:id/reject")
  @HttpCode(200)
  async rejectAsset(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideAssetRequestDto) {
    return { data: await this.assets.decide(id, "Rejected", dto.note) };
  }

  @Post("assets/requests/:id/fulfil")
  @HttpCode(200)
  async fulfilAsset(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideAssetRequestDto) {
    return { data: await this.assets.decide(id, "Fulfilled", dto.note) };
  }
}
