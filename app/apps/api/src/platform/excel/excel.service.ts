import { Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";
import { ValidationAppError } from "../errors/errors";
import { precheckXlsxZip, scanXlsxWorksheets } from "./zip-precheck";
import type { ColumnDef, TemplateSheetDef } from "./excel-template.types";

const REQUIRED_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCE8B2" } };
const DATA_VALIDATION_ROW_COUNT = 500;
export const MAX_IMPORT_DATA_ROWS = 5000;
export const MAX_IMPORT_COLUMNS = 100;
/** Hard ceiling on physical rows scanned (blank formatted rows count): 5,000 data rows + header + slack. Beyond this the sheet is rejected outright. */
const MAX_SCANNED_ROWS = 6_000;

function rejectUpload(message: string): never {
  throw new ValidationAppError([{ field: "file", code: "INVALID_WORKBOOK", message }]);
}

/**
 * Shared xlsx template-generation + parsing engine, used by every bulk-import
 * feature. Deliberately narrow: one rendering routine (generateTemplate is a
 * single-sheet call to generateMultiSheetTemplate) and one parsing routine
 * (parseSheet is a single-sheet call to parseWorkbook), so styling/parsing
 * rules never diverge between the single- and multi-sheet cases.
 */
@Injectable()
export class ExcelService {
  async generateTemplate(sheet: TemplateSheetDef): Promise<Buffer> {
    return this.generateMultiSheetTemplate([sheet]);
  }

  async generateMultiSheetTemplate(sheets: TemplateSheetDef[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    for (const sheetDef of sheets) {
      const worksheet = workbook.addWorksheet(sheetDef.sheetName);
      const columns = sheetDef.columns;

      worksheet.columns = columns.map((col) => ({
        key: col.key,
        width: Math.max(col.header.length, String(col.example ?? "").length, 12) + 2,
      }));

      const headerRow = worksheet.getRow(1);
      columns.forEach((col, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = col.required ? `${col.header}*` : col.header;
        cell.font = { bold: true };
        if (col.required) {
          cell.fill = REQUIRED_FILL;
        }
        const commentText = [col.friendlyHint, col.note].filter(Boolean).join(" — ");
        if (commentText) {
          cell.note = commentText;
        }
      });
      headerRow.commit();

      const exampleRows = sheetDef.exampleRows ?? [Object.fromEntries(columns.map((c) => [c.key, c.example ?? ""]))];
      for (const example of exampleRows) {
        const row = worksheet.addRow(columns.map((c) => example[c.key] ?? ""));
        row.font = { italic: true, color: { argb: "FF888888" } };
      }

      columns.forEach((col, index) => {
        if (!col.enumValues || col.enumValues.length === 0) return;
        const colLetter = worksheet.getColumn(index + 1).letter;
        for (let rowNum = 2; rowNum <= DATA_VALIDATION_ROW_COUNT; rowNum++) {
          worksheet.getCell(`${colLetter}${rowNum}`).dataValidation = {
            type: "list",
            allowBlank: !col.required,
            formulae: [`"${col.enumValues.join(",")}"`],
            showErrorMessage: true,
            errorTitle: "Invalid value",
            error: `Must be one of: ${col.enumValues.join(", ")}`,
          };
        }
      });
    }

    return (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
  }

  async parseSheet(buffer: Buffer, columns: ColumnDef[]): Promise<Record<string, unknown>[]> {
    const result = await this.parseWorkbook(buffer, [{ sheetName: "Sheet1", columns }], true);
    return Object.values(result)[0] ?? [];
  }

  /**
   * @param matchFirstSheetRegardlessOfName single-sheet callers (parseSheet)
   * don't know/care what the uploaded sheet is named — read whichever sheet
   * is first rather than requiring an exact name match.
   */
  async parseWorkbook(
    buffer: Buffer,
    sheets: TemplateSheetDef[],
    matchFirstSheetRegardlessOfName = false,
  ): Promise<Record<string, Record<string, unknown>[]>> {
    const precheck = precheckXlsxZip(buffer);
    if (!precheck.ok) rejectUpload(precheck.message);
    // Streaming cell/row count BEFORE exceljs inflates and parses the whole workbook on the event loop.
    const scan = await scanXlsxWorksheets(buffer);
    if (!scan.ok) rejectUpload(scan.message);

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      rejectUpload("The Excel file could not be read. Make sure it is a valid .xlsx workbook.");
    }

    const result: Record<string, Record<string, unknown>[]> = {};
    for (let i = 0; i < sheets.length; i++) {
      const sheetDef = sheets[i];
      const worksheet =
        matchFirstSheetRegardlessOfName && i === 0
          ? workbook.worksheets[0]
          : workbook.getWorksheet(sheetDef.sheetName);
      result[sheetDef.sheetName] = worksheet ? this.parseWorksheet(worksheet, sheetDef.columns) : [];
    }
    return result;
  }

  private parseWorksheet(worksheet: ExcelJS.Worksheet, columns: ColumnDef[]): Record<string, unknown>[] {
    if (worksheet.columnCount > MAX_IMPORT_COLUMNS) {
      rejectUpload(`The sheet "${worksheet.name}" has more than ${MAX_IMPORT_COLUMNS} columns. Use the downloaded template.`);
    }
    const headerRow = worksheet.getRow(1);
    const columnIndexByKey = new Map<string, number>();
    headerRow.eachCell((cell, colNumber) => {
      const normalized = String(cell.value ?? "")
        .replace(/\*$/, "")
        .trim()
        .toLowerCase();
      const match = columns.find((c) => c.header.trim().toLowerCase() === normalized);
      if (match) {
        columnIndexByKey.set(match.key, colNumber);
      }
    });

    const rows: Record<string, unknown>[] = [];
    const lastRow = Math.max(worksheet.rowCount, worksheet.actualRowCount);
    if (lastRow > MAX_SCANNED_ROWS) {
      rejectUpload(`The sheet "${worksheet.name}" is too large. Import at most ${MAX_IMPORT_DATA_ROWS} rows per file.`);
    }
    for (let rowNumber = 2; rowNumber <= lastRow; rowNumber++) {
      const excelRow = worksheet.getRow(rowNumber);
      const row: Record<string, unknown> = {};
      let hasAnyValue = false;

      for (const column of columns) {
        const colIndex = columnIndexByKey.get(column.key);
        if (!colIndex) continue;
        const rawValue = excelRow.getCell(colIndex).value;
        const normalizedValue = this.normalizeCellValue(rawValue, column);
        if (normalizedValue !== undefined && normalizedValue !== "") {
          row[column.key] = normalizedValue;
          hasAnyValue = true;
        }
      }

      if (hasAnyValue) {
        if (rows.length >= MAX_IMPORT_DATA_ROWS) {
          rejectUpload(`The sheet "${worksheet.name}" has more than ${MAX_IMPORT_DATA_ROWS} rows. Split it into smaller files.`);
        }
        rows.push(row);
      }
    }
    return rows;
  }

  private normalizeCellValue(rawValue: ExcelJS.CellValue, column: ColumnDef): unknown {
    if (rawValue === null || rawValue === undefined) return undefined;
    if (rawValue instanceof Date) {
      return column.isDate ? rawValue.toISOString().slice(0, 10) : rawValue.toISOString();
    }
    if (typeof rawValue === "object") {
      if ("richText" in rawValue) {
        // A rich-text cell.
        return rawValue.richText.map((r) => r.text).join("").trim();
      }
      if ("formula" in rawValue) {
        // A formula cell — use its computed result.
        const result = rawValue.result;
        return result instanceof Date ? (column.isDate ? result.toISOString().slice(0, 10) : result.toISOString()) : result;
      }
      if ("text" in rawValue) {
        // A hyperlink cell.
        return String(rawValue.text ?? "").trim();
      }
      return rawValue;
    }
    if (typeof rawValue === "string") {
      return rawValue.trim();
    }
    return rawValue;
  }
}
