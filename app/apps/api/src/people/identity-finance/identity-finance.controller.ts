import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { CreateBankAccountChangeRequestDto } from "./dto/create-bank-account-change-request.dto";
import { CreateBankAccountDto } from "./dto/create-bank-account.dto";
import { CreateIdentityDocumentChangeRequestDto } from "./dto/create-identity-document-change-request.dto";
import { CreateIdentityDocumentDto } from "./dto/create-identity-document.dto";
import { RevealSensitiveFieldDto } from "./dto/reveal-sensitive-field.dto";
import { UpsertInvestmentDeclarationDto } from "./dto/upsert-investment-declaration.dto";
import { UpsertTaxProfileDto } from "./dto/upsert-tax-profile.dto";
import { IdentityFinanceService } from "./identity-finance.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Specs: 04-national-identity.md, 06-bank-accounts.md, 07-tax-information.md */
@Controller("people/employees/:employeeId")
export class IdentityFinanceController {
  constructor(private readonly service: IdentityFinanceService) {}

  @Get("identity-finance")
  async getAll(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.getAll(employeeId);
    return { data };
  }

  @Post("identity-documents")
  @HttpCode(201)
  async addIdentityDocument(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: CreateIdentityDocumentDto) {
    const data = await this.service.addIdentityDocument(employeeId, dto);
    return { data };
  }

  @Post("bank-accounts")
  @HttpCode(201)
  async addBankAccount(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: CreateBankAccountDto) {
    const data = await this.service.addBankAccount(employeeId, dto);
    return { data };
  }

  @Put("tax-profile")
  @HttpCode(200)
  async upsertTaxProfile(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: UpsertTaxProfileDto) {
    const data = await this.service.upsertTaxProfile(employeeId, dto);
    return { data };
  }

  @Post("identity-finance/reveal")
  @HttpCode(200)
  async reveal(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: RevealSensitiveFieldDto) {
    const data = await this.service.reveal(employeeId, dto);
    return { data };
  }

  @Get("investment-declarations")
  async listInvestmentDeclarations(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.listInvestmentDeclarations(employeeId);
    return { data };
  }

  @Put("investment-declarations")
  @HttpCode(200)
  async upsertInvestmentDeclaration(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: UpsertInvestmentDeclarationDto) {
    const data = await this.service.upsertInvestmentDeclaration(employeeId, dto);
    return { data };
  }

  @Post("bank-account-change-requests")
  @HttpCode(201)
  async requestBankAccountChange(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: CreateBankAccountChangeRequestDto) {
    const data = await this.service.requestBankAccountChange(employeeId, dto);
    return { data };
  }

  @Post("identity-document-change-requests")
  @HttpCode(201)
  async requestIdentityDocumentChange(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: CreateIdentityDocumentChangeRequestDto) {
    const data = await this.service.requestIdentityDocumentChange(employeeId, dto);
    return { data };
  }
}
