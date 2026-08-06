import { Injectable } from "@nestjs/common";
import PDFDocument from "pdfkit";
import type { AmountRow, FnfStatementPdfData, GrossExemptTaxableRow, LoanRow, MonthColumnRow, PayslipPdfData } from "./pdf.types";

const PAGE_MARGIN = 40;
const LINE_HEIGHT = 16;
const LABEL_COLOR = "#555555";
const RULE_COLOR = "#cccccc";
const HEADING_COLOR = "#1a1a1a";

function money(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}Rs. ${Math.abs(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Real, print-ready PDF generation for Payslip + Full & Final Settlement —
 * "can we generate these documents without manual intervention" gap closure.
 * Deliberately a clean, modern bordered-table layout rather than a
 * pixel-perfect replica of an old dot-matrix payslip's ASCII-box aesthetic
 * (see the implementation plan) — same information architecture, different
 * visual style, using pdfkit's programmatic layout primitives directly
 * rather than an HTML/CSS renderer.
 */
@Injectable()
export class PdfService {
  async generatePayslipPdf(data: PayslipPdfData): Promise<Buffer> {
    const doc = new PDFDocument({ margin: PAGE_MARGIN, size: "A4" });
    const done = this.collect(doc);

    this.writeTitleBlock(doc, data.companyName, `Payslip for ${data.periodLabel}`);

    this.writeKeyValueGrid(doc, [
      { label: "Employee Code", value: data.employeeCode },
      { label: "Employee Name", value: data.employeeName },
      { label: "Location", value: data.payslipLocation ?? "—" },
      { label: "UAN", value: data.uan ?? "—" },
      { label: "PF A/c No.", value: data.pfAccountNumber ?? "—" },
      { label: "Pension A/c No.", value: data.pensionAccountNumber ?? "—" },
      { label: "ESIC A/c No.", value: data.esicNumber ?? "—" },
      { label: "Bank", value: data.bankName ? `${data.bankName} — ${data.bankAccountNumber ?? "—"}` : "—" },
    ]);

    doc.moveDown(0.5);
    const earningsRows: AmountRow[] = [...data.earnings];
    if (data.arrears > 0) earningsRows.push({ label: "Arrears", amount: data.arrears });
    this.writeTwoColumnAmountTables(
      doc,
      "Earnings",
      earningsRows,
      data.grossEarnings,
      "Deductions",
      data.deductions,
      data.totalDeductions,
    );

    doc.moveDown(0.5);
    this.writeNetPayBanner(doc, data.netPay);

    doc.moveDown(1);
    this.sectionHeading(doc, "Attendance");
    doc
      .fontSize(9)
      .fillColor(LABEL_COLOR)
      .text(
        `Paid Days: ${data.payableDays} of ${data.totalWorkingDays}   |   Absent: ${data.absentDays.length}   |   Half Day: ${data.halfDays.length}`,
        PAGE_MARGIN,
        doc.y,
        { width: doc.page.width - PAGE_MARGIN * 2 },
      );
    doc.moveDown(0.3);
    this.writeAttendanceCalendar(doc, data.daysInMonth, data.absentDays, data.halfDays);

    if (data.loans.length > 0) {
      doc.moveDown(1);
      this.sectionHeading(doc, "Loan / EMI Balances");
      this.writeLoanTable(doc, data.loans);
    }

    this.writeFooter(doc);
    doc.end();
    return done;
  }

  async generateFnfStatementPdf(data: FnfStatementPdfData): Promise<Buffer> {
    const doc = new PDFDocument({ margin: PAGE_MARGIN, size: "A4" });
    const done = this.collect(doc);

    this.writeTitleBlock(doc, data.companyName, "Full & Final Settlement Statement");

    this.writeKeyValueGrid(doc, [
      { label: "Employee Code", value: data.employeeCode },
      { label: "Employee Name", value: data.employeeName },
      { label: "Department", value: data.department ?? "—" },
      { label: "Designation", value: data.designation ?? "—" },
      { label: "Band", value: data.band ?? "—" },
      { label: "Cost Center", value: data.costCenter ?? "—" },
      { label: "Date of Birth", value: data.dob ?? "—" },
      { label: "Date of Joining", value: data.doj ?? "—" },
      { label: "Exit Date", value: data.exitDate },
      { label: "PAN", value: data.pan ?? "—" },
      { label: "UAN", value: data.uan ?? "—" },
      { label: "Bank", value: data.bankName ? `${data.bankName} — ${data.bankAccountNumber ?? "—"} (${data.ifscCode ?? "—"})` : "—" },
      { label: "Leave Encashment Days", value: data.leaveEncashmentDays.toFixed(2) },
    ]);

    doc.moveDown(0.5);
    this.writeTwoColumnAmountTables(doc, "Earnings", data.earnings, data.grossEarnings, "Deductions", data.deductions, data.totalDeductions);

    doc.moveDown(0.5);
    this.writeNetPayBanner(doc, data.netPayable);
    doc.fontSize(9).fillColor(LABEL_COLOR).text(data.netPayableInWords, PAGE_MARGIN, doc.y + 2);

    this.ensureSpace(doc, 160);
    doc.moveDown(1);
    this.sectionHeading(doc, `Income Tax Worksheet (${data.taxRegime} Regime)`);
    this.writeKeyValueGrid(doc, [
      { label: "Standard Deduction", value: money(data.taxWorksheet.standardDeduction) },
      { label: "Previous Employer Taxable Income", value: money(data.taxWorksheet.previousEmployerTaxableIncome) },
      { label: "Previous Employer Professional Tax", value: money(data.taxWorksheet.previousEmployerProfessionalTax) },
      { label: "Chapter VI-A Deductions", value: money(data.taxWorksheet.chapter6ADeductions) },
      { label: "Taxable Income", value: money(data.taxWorksheet.taxableIncome) },
      { label: "Total Tax", value: money(data.taxWorksheet.totalTax) },
      { label: "Tax Rebate u/s 87A", value: money(data.taxWorksheet.taxRebateUnder87A) },
      { label: "Surcharge", value: money(data.taxWorksheet.surcharge) },
      { label: "Health & Education Cess", value: money(data.taxWorksheet.healthAndEducationCess) },
      { label: "Net Tax", value: money(data.taxWorksheet.netTax) },
      { label: "Tax Deducted Till Date", value: money(data.taxWorksheet.taxDeductedTillDate) },
      { label: "Tax to be Deducted", value: money(data.taxWorksheet.taxToBeDeducted) },
    ]);

    if (data.grossExemptTaxableRows.length > 0) {
      this.ensureSpace(doc, 120);
      doc.moveDown(1);
      this.sectionHeading(doc, "Gross / Exempt / Taxable Breakdown");
      this.writeGrossExemptTaxableTable(doc, data.grossExemptTaxableRows);
    }

    this.ensureSpace(doc, 140);
    doc.moveDown(1);
    this.sectionHeading(doc, "HRA Exemption — Month by Month");
    this.writeMonthColumnTable(doc, data.monthLabels, data.hraTable);

    this.ensureSpace(doc, 80);
    doc.moveDown(1);
    this.sectionHeading(doc, "TDS Deducted — Month by Month");
    this.writeMonthColumnTable(doc, data.monthLabels, [data.tdsRow]);

    this.writeFooter(doc);
    doc.end();
    return done;
  }

  private collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    return new Promise((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
  }

  private ensureSpace(doc: PDFKit.PDFDocument, needed: number): void {
    if (doc.y + needed > doc.page.height - PAGE_MARGIN) {
      doc.addPage();
    }
  }

  private writeTitleBlock(doc: PDFKit.PDFDocument, companyName: string, subtitle: string): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    doc.fontSize(16).fillColor(HEADING_COLOR).font("Helvetica-Bold").text(companyName, PAGE_MARGIN, doc.y, { width: usableWidth, align: "center" });
    doc.fontSize(11).font("Helvetica").fillColor(LABEL_COLOR).text(subtitle, PAGE_MARGIN, doc.y, { width: usableWidth, align: "center" });
    doc.moveDown(1);
  }

  private sectionHeading(doc: PDFKit.PDFDocument, text: string): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    doc.fontSize(11).font("Helvetica-Bold").fillColor(HEADING_COLOR).text(text, PAGE_MARGIN, doc.y, { width: usableWidth });
    doc.moveDown(0.3);
    doc.font("Helvetica");
  }

  private writeKeyValueGrid(doc: PDFKit.PDFDocument, rows: { label: string; value: string }[]): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const colWidth = usableWidth / 2;
    doc.fontSize(9);
    for (let i = 0; i < rows.length; i += 2) {
      const y = doc.y;
      this.writeLabelValue(doc, rows[i], PAGE_MARGIN, y, colWidth);
      if (rows[i + 1]) this.writeLabelValue(doc, rows[i + 1], PAGE_MARGIN + colWidth, y, colWidth);
      doc.y = y + LINE_HEIGHT;
    }
  }

  private writeLabelValue(doc: PDFKit.PDFDocument, row: { label: string; value: string }, x: number, y: number, width: number): void {
    doc.fillColor(LABEL_COLOR).text(`${row.label}:`, x, y, { width: width * 0.45, continued: false });
    doc.fillColor(HEADING_COLOR).text(row.value, x + width * 0.45, y, { width: width * 0.55 });
  }

  private writeTwoColumnAmountTables(
    doc: PDFKit.PDFDocument,
    leftTitle: string,
    leftRows: AmountRow[],
    leftTotal: number,
    rightTitle: string,
    rightRows: AmountRow[],
    rightTotal: number,
  ): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const colWidth = usableWidth / 2 - 10;
    const leftX = PAGE_MARGIN;
    const rightX = PAGE_MARGIN + usableWidth / 2 + 10;
    const startY = doc.y;

    const leftEndY = this.writeAmountColumn(doc, leftTitle, leftRows, leftTotal, leftX, startY, colWidth);
    const rightEndY = this.writeAmountColumn(doc, rightTitle, rightRows, rightTotal, rightX, startY, colWidth);
    doc.y = Math.max(leftEndY, rightEndY);
  }

  private writeAmountColumn(doc: PDFKit.PDFDocument, title: string, rows: AmountRow[], total: number, x: number, y: number, width: number): number {
    doc.fontSize(10).font("Helvetica-Bold").fillColor(HEADING_COLOR).text(title, x, y, { width });
    let cursorY = y + LINE_HEIGHT;
    doc.font("Helvetica").fontSize(9);
    for (const row of rows) {
      doc.fillColor(LABEL_COLOR).text(row.label, x, cursorY, { width: width * 0.6 });
      doc.fillColor(HEADING_COLOR).text(row.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 }), x + width * 0.6, cursorY, { width: width * 0.4, align: "right" });
      cursorY += LINE_HEIGHT;
    }
    doc.moveTo(x, cursorY).lineTo(x + width, cursorY).strokeColor(RULE_COLOR).stroke();
    cursorY += 4;
    doc.font("Helvetica-Bold").fillColor(HEADING_COLOR).text("Total", x, cursorY, { width: width * 0.6 });
    doc.text(total.toLocaleString("en-IN", { minimumFractionDigits: 2 }), x + width * 0.6, cursorY, { width: width * 0.4, align: "right" });
    return cursorY + LINE_HEIGHT;
  }

  private writeNetPayBanner(doc: PDFKit.PDFDocument, netPay: number): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const y = doc.y;
    doc.rect(PAGE_MARGIN, y, usableWidth, 26).fill("#f2f5ff");
    doc.fillColor(HEADING_COLOR).font("Helvetica-Bold").fontSize(11).text("Net Pay", PAGE_MARGIN + 10, y + 7, { continued: false });
    doc.text(money(netPay), PAGE_MARGIN, y + 7, { width: usableWidth - 10, align: "right" });
    doc.font("Helvetica");
    doc.y = y + 26 + 6;
  }

  private writeAttendanceCalendar(doc: PDFKit.PDFDocument, daysInMonth: number, absentDays: number[], halfDays: number[]): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const cols = 10;
    const cellWidth = usableWidth / cols;
    const cellHeight = 20;
    const absentSet = new Set(absentDays);
    const halfDaySet = new Set(halfDays);
    let x = PAGE_MARGIN;
    let y = doc.y;
    doc.fontSize(8);
    for (let day = 1; day <= daysInMonth; day++) {
      const isAbsent = absentSet.has(day);
      const isHalf = halfDaySet.has(day);
      if (isAbsent || isHalf) {
        doc.rect(x, y, cellWidth - 2, cellHeight - 2).fill(isAbsent ? "#fde2e2" : "#fff3cd");
      } else {
        doc.rect(x, y, cellWidth - 2, cellHeight - 2).stroke(RULE_COLOR);
      }
      doc.fillColor(HEADING_COLOR).text(String(day), x, y + 5, { width: cellWidth - 2, align: "center" });
      x += cellWidth;
      if ((day % cols === 0 && day !== daysInMonth) || day === daysInMonth) {
        x = PAGE_MARGIN;
        y += cellHeight;
      }
    }
    doc.y = y + cellHeight;
  }

  private writeLoanTable(doc: PDFKit.PDFDocument, loans: LoanRow[]): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const labelWidth = usableWidth * 0.4;
    const colWidth = usableWidth * 0.3;
    let y = doc.y;
    doc.fontSize(9).font("Helvetica-Bold");
    doc.fillColor(HEADING_COLOR).text("Loan / Advance", PAGE_MARGIN, y, { width: labelWidth });
    doc.text("Outstanding Balance", PAGE_MARGIN + labelWidth, y, { width: colWidth, align: "right" });
    doc.text("Monthly Installment", PAGE_MARGIN + labelWidth + colWidth, y, { width: colWidth, align: "right" });
    y += LINE_HEIGHT;
    doc.font("Helvetica");
    for (const loan of loans) {
      doc.fillColor(LABEL_COLOR).text(loan.label, PAGE_MARGIN, y, { width: labelWidth });
      doc.fillColor(HEADING_COLOR).text(loan.outstandingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 }), PAGE_MARGIN + labelWidth, y, { width: colWidth, align: "right" });
      doc.text(loan.monthlyInstallment.toLocaleString("en-IN", { minimumFractionDigits: 2 }), PAGE_MARGIN + labelWidth + colWidth, y, { width: colWidth, align: "right" });
      y += LINE_HEIGHT;
    }
    doc.y = y;
  }

  private writeGrossExemptTaxableTable(doc: PDFKit.PDFDocument, rows: GrossExemptTaxableRow[]): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const labelWidth = usableWidth * 0.4;
    const colWidth = usableWidth * 0.2;
    let y = doc.y;
    doc.fontSize(9).font("Helvetica-Bold").fillColor(HEADING_COLOR);
    doc.text("Description", PAGE_MARGIN, y, { width: labelWidth });
    doc.text("Gross", PAGE_MARGIN + labelWidth, y, { width: colWidth, align: "right" });
    doc.text("Exempt", PAGE_MARGIN + labelWidth + colWidth, y, { width: colWidth, align: "right" });
    doc.text("Taxable", PAGE_MARGIN + labelWidth + colWidth * 2, y, { width: colWidth, align: "right" });
    y += LINE_HEIGHT;
    doc.font("Helvetica").fontSize(9);
    for (const row of rows) {
      doc.fillColor(LABEL_COLOR).text(row.label, PAGE_MARGIN, y, { width: labelWidth });
      doc.fillColor(HEADING_COLOR).text(row.gross.toLocaleString("en-IN", { minimumFractionDigits: 2 }), PAGE_MARGIN + labelWidth, y, { width: colWidth, align: "right" });
      doc.text(row.exempt.toLocaleString("en-IN", { minimumFractionDigits: 2 }), PAGE_MARGIN + labelWidth + colWidth, y, { width: colWidth, align: "right" });
      doc.text(row.taxable.toLocaleString("en-IN", { minimumFractionDigits: 2 }), PAGE_MARGIN + labelWidth + colWidth * 2, y, { width: colWidth, align: "right" });
      y += LINE_HEIGHT;
    }
    doc.y = y;
  }

  private writeMonthColumnTable(doc: PDFKit.PDFDocument, monthLabels: string[], rows: MonthColumnRow[]): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    const labelWidth = usableWidth * 0.16;
    const colWidth = (usableWidth - labelWidth) / (monthLabels.length + 1);
    let y = doc.y;
    doc.fontSize(7).font("Helvetica-Bold").fillColor(HEADING_COLOR);
    doc.text("", PAGE_MARGIN, y, { width: labelWidth });
    monthLabels.forEach((label, i) => {
      doc.text(label, PAGE_MARGIN + labelWidth + i * colWidth, y, { width: colWidth, align: "right" });
    });
    doc.text("Total", PAGE_MARGIN + labelWidth + monthLabels.length * colWidth, y, { width: colWidth, align: "right" });
    y += LINE_HEIGHT * 0.8;

    doc.font("Helvetica").fontSize(7);
    for (const row of rows) {
      doc.fillColor(LABEL_COLOR).text(row.label, PAGE_MARGIN, y, { width: labelWidth });
      row.values.forEach((value, i) => {
        doc.fillColor(HEADING_COLOR).text(value === null ? "—" : value.toLocaleString("en-IN", { maximumFractionDigits: 0 }), PAGE_MARGIN + labelWidth + i * colWidth, y, {
          width: colWidth,
          align: "right",
        });
      });
      doc.font("Helvetica-Bold").text(row.total.toLocaleString("en-IN", { maximumFractionDigits: 0 }), PAGE_MARGIN + labelWidth + monthLabels.length * colWidth, y, {
        width: colWidth,
        align: "right",
      });
      doc.font("Helvetica");
      y += LINE_HEIGHT * 0.8;
    }
    doc.y = y;
  }

  private writeFooter(doc: PDFKit.PDFDocument): void {
    const usableWidth = doc.page.width - PAGE_MARGIN * 2;
    doc.moveDown(2);
    doc
      .fontSize(7)
      .fillColor(LABEL_COLOR)
      .text("This is a system-generated document and does not require a signature.", PAGE_MARGIN, doc.y, { width: usableWidth, align: "center" });
  }
}
