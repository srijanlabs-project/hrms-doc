import type { ColumnDef, TemplateSheetDef } from "../../../platform/excel/excel-template.types";

/** "All upload" gap closure — Company Setup Excel template/parser column definitions, kept beside setup-steps.dto.ts. */

const DEPARTMENT_COLUMNS: ColumnDef[] = [
  { key: "code", header: "Code", required: true, example: "ENG", friendlyHint: "short, capital letters/numbers/-/_ only (2-20 characters)" },
  { key: "name", header: "Name", required: true, example: "Engineering", friendlyHint: "a short descriptive name (2-120 characters)" },
  {
    key: "parentCode",
    header: "Parent Code",
    required: false,
    friendlyHint: "another department's Code from this same sheet, or one that already exists",
    note: "Leave blank for a top-level department.",
  },
];

const DESIGNATION_COLUMNS: ColumnDef[] = [
  { key: "code", header: "Code", required: true, example: "SWE2", friendlyHint: "short, capital letters/numbers/-/_ only (2-20 characters)" },
  { key: "title", header: "Title", required: true, example: "Software Engineer II", friendlyHint: "a short descriptive title (2-120 characters)" },
  {
    key: "careerTrack",
    header: "Career Track",
    required: false,
    example: "IC",
    enumValues: ["IC", "Managerial"],
    friendlyHint: "either IC (individual contributor) or Managerial",
  },
];

const GRADE_COLUMNS: ColumnDef[] = [
  { key: "code", header: "Code", required: true, example: "G3", friendlyHint: "short, capital letters/numbers/-/_ only (2-20 characters)" },
  { key: "name", header: "Name", required: true, example: "Grade 3", friendlyHint: "a short descriptive name (2-120 characters)" },
  { key: "band", header: "Band", required: false, example: "Mid", friendlyHint: "a short band label, e.g. Junior/Mid/Senior" },
];

export const STRUCTURE_SHEETS: TemplateSheetDef[] = [
  { sheetName: "Departments", columns: DEPARTMENT_COLUMNS },
  { sheetName: "Designations", columns: DESIGNATION_COLUMNS },
  { sheetName: "Grades", columns: GRADE_COLUMNS },
];

export const EMPLOYEES_COLUMNS: ColumnDef[] = [
  { key: "employeeCode", header: "Employee Code", required: true, example: "ENG-101", friendlyHint: "short, capital letters/numbers/-/_ only (2-20 characters)" },
  {
    key: "legalName",
    header: "Legal Name",
    required: true,
    example: "Jane Doe",
    friendlyHint: "the employee's full legal name (letters, spaces, apostrophes, hyphens, and periods only)",
  },
  { key: "personalEmail", header: "Personal Email", required: false, example: "jane.doe@example.com", friendlyHint: "a valid email address" },
  { key: "joiningDate", header: "Joining Date", required: false, example: "2026-01-15", friendlyHint: "a date in YYYY-MM-DD format", isDate: true },
  { key: "dateOfBirth", header: "Date Of Birth", required: false, example: "1990-05-12", friendlyHint: "a date in YYYY-MM-DD format, in the past", isDate: true },
  { key: "mobileNumber", header: "Mobile Number", required: false, example: "+919812345001", friendlyHint: "7-15 digits, optionally starting with +" },
  {
    key: "departmentCode",
    header: "Department Code",
    required: false,
    example: "ENG",
    friendlyHint: "a Code from the Structure step's Departments sheet",
  },
  {
    key: "designationCode",
    header: "Designation Code",
    required: false,
    example: "SWE2",
    friendlyHint: "a Code from the Structure step's Designations sheet",
  },
  {
    key: "gradeCode",
    header: "Grade Code",
    required: false,
    example: "G3",
    friendlyHint: "a Code from the Structure step's Grades sheet",
  },
];

export const MANAGERS_COLUMNS: ColumnDef[] = [
  { key: "employeeCode", header: "Employee Code", required: true, example: "ENG-101", friendlyHint: "an existing employee's Employee Code" },
  {
    key: "managerEmployeeCode",
    header: "Manager Employee Code",
    required: true,
    example: "ENG-050",
    friendlyHint: "this person's manager's Employee Code (must already exist)",
  },
];

export const SALARY_COLUMNS: ColumnDef[] = [
  { key: "employeeCode", header: "Employee Code", required: true, example: "ENG-101", friendlyHint: "an existing employee's Employee Code" },
  { key: "monthlyBasic", header: "Monthly Basic", required: true, example: 50000, friendlyHint: "a number of rupees, 0 or more" },
  { key: "effectiveFrom", header: "Effective From", required: true, example: "2026-01-01", friendlyHint: "a date in YYYY-MM-DD format", isDate: true },
];
