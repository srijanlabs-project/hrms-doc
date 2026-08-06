import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { TenantBoundaryError } from "../../platform/errors/errors";
import type { GenerateFiscalPeriodsDto } from "./dto/generate-fiscal-periods.dto";
import { FiscalPeriodRepository } from "./fiscal-period.repository";

const DEFAULT_FISCAL_YEAR_START_MONTH = 4;

/**
 * "Fiscal calendar" catalog gap closure — a real queryable period ledger
 * generated from a fiscal-year start month, replacing Company's single flat
 * fiscalYearStartMonth field with actual quarter/half boundaries a report
 * can join against.
 */
@Injectable()
export class FiscalPeriodService {
  constructor(
    private readonly repository: FiscalPeriodRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async generate(dto: GenerateFiscalPeriodsDto) {
    const tenantId = this.requireTenantId();
    const startMonth = dto.fiscalYearStartMonth ?? DEFAULT_FISCAL_YEAR_START_MONTH;
    const fyStart = new Date(Date.UTC(dto.fiscalYear, startMonth - 1, 1));

    const addMonths = (date: Date, months: number) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const dayBefore = (date: Date) => new Date(date.getTime() - 24 * 60 * 60 * 1000);

    const fyEnd = dayBefore(addMonths(fyStart, 12));
    const h1End = dayBefore(addMonths(fyStart, 6));
    const h2Start = addMonths(fyStart, 6);
    const label = `FY${dto.fiscalYear}`;

    const rows = [
      { fiscalYear: dto.fiscalYear, periodType: "FY", periodLabel: label, startDate: fyStart, endDate: fyEnd },
      { fiscalYear: dto.fiscalYear, periodType: "H1", periodLabel: `${label}-H1`, startDate: fyStart, endDate: h1End },
      { fiscalYear: dto.fiscalYear, periodType: "H2", periodLabel: `${label}-H2`, startDate: h2Start, endDate: fyEnd },
      ...[0, 1, 2, 3].map((q) => ({
        fiscalYear: dto.fiscalYear,
        periodType: `Q${q + 1}`,
        periodLabel: `${label}-Q${q + 1}`,
        startDate: addMonths(fyStart, q * 3),
        endDate: dayBefore(addMonths(fyStart, (q + 1) * 3)),
      })),
    ];

    return this.repository.createMany(tenantId, rows);
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
