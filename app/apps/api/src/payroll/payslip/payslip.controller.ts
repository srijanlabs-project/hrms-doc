import { Controller, Get, Param, ParseIntPipe, Res } from "@nestjs/common";
import type { Response } from "express";
import { PayslipService } from "./payslip.service";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/09-payroll/07-full-and-final-settlement.md (payslip view). */
@Controller("payroll/payslips")
export class PayslipController {
  constructor(private readonly service: PayslipService) {}

  @Get("my")
  async listMine() {
    const data = await this.service.listMine();
    return { data };
  }

  @Get("my/:year/:month")
  async getMine(@Param("year", ParseIntPipe) year: number, @Param("month", ParseIntPipe) month: number) {
    const data = await this.service.getMine(year, month);
    return { data };
  }

  /** "Payslip PDF" gap closure — a real, print-ready document, not just JSON. */
  @Get("my/:year/:month/pdf")
  async getMinePdf(@Param("year", ParseIntPipe) year: number, @Param("month", ParseIntPipe) month: number, @Res() res: Response) {
    const buffer = await this.service.getMinePdf(year, month);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="payslip-${year}-${String(month).padStart(2, "0")}.pdf"`);
    res.send(buffer);
  }
}
