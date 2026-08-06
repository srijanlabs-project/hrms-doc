import { Module } from "@nestjs/common";
import { PdfService } from "./pdf.service";

/** Real PDF rendering engine for Payslip + Full & Final Settlement documents — see the implementation plan. No controllers of its own. */
@Module({
  providers: [PdfService],
  exports: [PdfService],
})
export class PdfModule {}
