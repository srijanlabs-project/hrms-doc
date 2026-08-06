import type { ValidationError } from "class-validator";
import { friendlyLookupError, translateValidationErrors } from "./friendly-validation";
import type { ColumnDef } from "./excel-template.types";

const COLUMNS: ColumnDef[] = [
  { key: "employeeCode", header: "Employee Code", required: true, friendlyHint: "capital letters, numbers, - or _ only, 2-20 characters" },
  { key: "personalEmail", header: "Personal Email", required: false, friendlyHint: "a valid email address" },
  { key: "leaveType", header: "Leave Type", required: true, enumValues: ["Casual", "Sick"], friendlyHint: "one of: Casual, Sick" },
];

function error(property: string, value: unknown, constraints: Record<string, string>): ValidationError {
  return { property, value, constraints, children: [] } as ValidationError;
}

describe("translateValidationErrors", () => {
  it("turns a missing-required failure into a plain 'X is required' message", () => {
    const messages = translateValidationErrors(
      [error("employeeCode", "", { isNotEmpty: "employeeCode should not be empty" })],
      COLUMNS,
    );
    expect(messages).toEqual([{ field: "Employee Code", message: "Employee Code is required." }]);
  });

  it("treats an undefined value on an isDefined constraint as missing-required too", () => {
    const messages = translateValidationErrors(
      [error("leaveType", undefined, { isDefined: "leaveType should not be null or undefined" })],
      COLUMNS,
    );
    expect(messages).toEqual([{ field: "Leave Type", message: "Leave Type is required." }]);
  });

  it("uses the column's friendlyHint (not the raw constraint text) for a format failure, echoing the entered value", () => {
    const messages = translateValidationErrors(
      [error("personalEmail", "not-an-email", { isEmail: "personalEmail must be an email" })],
      COLUMNS,
    );
    expect(messages).toEqual([
      { field: "Personal Email", message: "Personal Email should be a valid email address. You entered: 'not-an-email'." },
    ]);
  });

  it("does not leak raw class-validator constraint text for a known column", () => {
    const messages = translateValidationErrors(
      [error("employeeCode", "e", { minLength: "employeeCode must be longer than or equal to 2 characters", matches: "employeeCode must match /^[A-Z0-9_-]+$/" })],
      COLUMNS,
    );
    expect(messages[0].message).not.toMatch(/must match|regex|constraint/i);
    expect(messages[0].message).toContain("capital letters, numbers, - or _ only");
  });

  it("falls back to the raw constraint text when no ColumnDef matches the field", () => {
    const messages = translateValidationErrors(
      [error("someUnmappedField", "x", { isString: "someUnmappedField must be a string" })],
      COLUMNS,
    );
    expect(messages).toEqual([{ field: "someUnmappedField", message: "someUnmappedField must be a string" }]);
  });
});

describe("friendlyLookupError", () => {
  it("produces a plain-language 'no X found with code' message", () => {
    expect(friendlyLookupError("department", "Department Code", "ENG-99")).toEqual({
      field: "Department Code",
      message: "No department found with the code 'ENG-99'.",
    });
  });
});
