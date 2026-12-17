import { ExcelService } from "./excel.service";
import type { ColumnDef, TemplateSheetDef } from "./excel-template.types";

describe("ExcelService", () => {
  const service = new ExcelService();

  const columns: ColumnDef[] = [
    { key: "code", header: "Code", required: true, example: "ENG", friendlyHint: "a short code" },
    { key: "name", header: "Name", required: true, example: "Engineering", friendlyHint: "a name" },
    {
      key: "startDate",
      header: "Start Date",
      required: false,
      example: "2026-01-15",
      friendlyHint: "a date in YYYY-MM-DD format",
      isDate: true,
    },
    { key: "status", header: "Status", required: false, enumValues: ["Active", "Inactive"], friendlyHint: "Active or Inactive" },
  ];

  it("round-trips a generated template through its own parser", async () => {
    const sheet: TemplateSheetDef = {
      sheetName: "Departments",
      columns,
      exampleRows: [{ code: "ENG", name: "Engineering", startDate: "2026-01-15", status: "Active" }],
    };
    const buffer = await service.generateTemplate(sheet);
    const rows = await service.parseSheet(buffer, columns);

    expect(rows).toEqual([{ code: "ENG", name: "Engineering", startDate: "2026-01-15", status: "Active" }]);
  });

  it("matches headers case-insensitively and trims surrounding whitespace, ignoring a trailing asterisk", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");
    worksheet.addRow([" code*", " NAME "]);
    worksheet.addRow(["  eng  ", " Engineering "]);
    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;

    const rows = await service.parseSheet(buffer, [
      { key: "code", header: "Code", required: true, friendlyHint: "a short code" },
      { key: "name", header: "Name", required: true, friendlyHint: "a name" },
    ]);

    expect(rows).toEqual([{ code: "eng", name: "Engineering" }]);
  });

  it("skips rows where every mapped column is blank", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");
    worksheet.addRow(["Code", "Name"]);
    worksheet.addRow(["ENG", "Engineering"]);
    worksheet.addRow(["", ""]);
    worksheet.addRow([null, null]);
    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;

    const rows = await service.parseSheet(buffer, [
      { key: "code", header: "Code", required: true, friendlyHint: "a short code" },
      { key: "name", header: "Name", required: true, friendlyHint: "a name" },
    ]);

    expect(rows).toEqual([{ code: "ENG", name: "Engineering" }]);
  });

  it("normalizes a Date-object cell to YYYY-MM-DD only when the column is flagged isDate", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");
    worksheet.addRow(["Start Date"]);
    const row = worksheet.addRow([]);
    row.getCell(1).value = new Date(Date.UTC(2026, 0, 15));
    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;

    const rows = await service.parseSheet(buffer, [
      { key: "startDate", header: "Start Date", required: false, friendlyHint: "a date", isDate: true },
    ]);

    expect(rows).toEqual([{ startDate: "2026-01-15" }]);
  });

  it("builds a multi-sheet workbook where each sheet parses back under its own sheet name", async () => {
    const sheets: TemplateSheetDef[] = [
      { sheetName: "Departments", columns: [{ key: "code", header: "Code", required: true, friendlyHint: "a short code" }] },
      { sheetName: "Grades", columns: [{ key: "code", header: "Code", required: true, friendlyHint: "a short code" }] },
    ];
    const buffer = await service.generateMultiSheetTemplate(sheets);
    const result = await service.parseWorkbook(buffer, sheets);

    expect(Object.keys(result)).toEqual(["Departments", "Grades"]);
  });
  it("rejects a workbook with more than 100,000 cells (before it is parsed)", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");
    worksheet.addRow(["Code", "Name"]);
    for (let r = 0; r < 1100; r++) worksheet.addRow(Array.from({ length: 100 }, (_, c) => `v${r}-${c}`));
    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
    await expect(service.parseSheet(buffer, columns)).rejects.toMatchObject({ fieldErrors: [{ code: "INVALID_WORKBOOK", message: expect.stringMatching(/100,000 cells/) }] });
  }, 60_000);

  it("rejects more than 5,000 data rows", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet1");
    worksheet.addRow(["Code", "Name"]);
    for (let r = 0; r < 5001; r++) worksheet.addRow([`C${r}`, `N${r}`]);
    const buffer = (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
    await expect(service.parseSheet(buffer, columns)).rejects.toMatchObject({ fieldErrors: [{ code: "INVALID_WORKBOOK" }] });
  }, 60_000);
});
