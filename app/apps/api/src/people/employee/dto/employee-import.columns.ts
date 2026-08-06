import type { ColumnDef } from "../../../platform/excel/excel-template.types";

/**
 * "All upload" gap closure — shared column definitions for the Employee
 * Excel template/parser, reused by both bulk-import paths (the standalone
 * Employee Bulk Import and Generic Import's Employee entity type). Kept
 * beside CreateEmployeeDto so a validation-rule change is a visible one-line
 * diff next to this list, not a silent drift.
 */
export const EMPLOYEE_IMPORT_COLUMNS: ColumnDef[] = [
  {
    key: "employeeCode",
    header: "Employee Code",
    required: true,
    example: "ENG-101",
    friendlyHint: "short, using only capital letters, numbers, dashes, or underscores (2-20 characters)",
  },
  {
    key: "legalName",
    header: "Legal Name",
    required: true,
    example: "Jane Doe",
    friendlyHint: "the employee's full legal name (letters, spaces, apostrophes, hyphens, and periods only)",
  },
  {
    key: "preferredName",
    header: "Preferred Name",
    required: false,
    example: "Jane",
    friendlyHint: "a nickname or preferred first name (letters, spaces, apostrophes, hyphens, and periods only)",
  },
  {
    key: "dateOfBirth",
    header: "Date Of Birth",
    required: false,
    example: "1990-05-12",
    friendlyHint: "a date in YYYY-MM-DD format, in the past",
    isDate: true,
  },
  {
    key: "personalEmail",
    header: "Personal Email",
    required: false,
    example: "jane.doe@example.com",
    friendlyHint: "a valid email address",
  },
  {
    key: "mobileNumber",
    header: "Mobile Number",
    required: false,
    example: "+919812345001",
    friendlyHint: "7-15 digits, optionally starting with +",
  },
  {
    key: "departmentCode",
    header: "Department Code",
    required: false,
    example: "ENG",
    friendlyHint: "the Code of an existing department (see the Departments list)",
    note: "Must match an existing department's Code exactly.",
  },
  {
    key: "managerEmployeeCode",
    header: "Manager Employee Code",
    required: false,
    example: "ENG-050",
    friendlyHint: "the Employee Code of this person's manager (must already exist)",
    note: "Must match an existing employee's Employee Code exactly.",
  },
  {
    key: "joiningDate",
    header: "Joining Date",
    required: false,
    example: "2026-01-15",
    friendlyHint: "a date in YYYY-MM-DD format",
    isDate: true,
  },
];
