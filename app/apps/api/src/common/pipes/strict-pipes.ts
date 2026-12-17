import { Injectable, type PipeTransform } from "@nestjs/common";
import { ValidationAppError } from "../../platform/errors/errors";
import { isCalendarDate } from "../validators/calendar-date";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isStrictUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * `@Query("x")` / `@Param("x")` / `@Body("x")` primitives bypass the global ValidationPipe, and
 * Express's default (qs) query parser turns `?x[not]=y` into an object that Prisma would treat as a
 * filter operator. This pipe rejects anything that is not a plain string UUID.
 */
@Injectable()
export class StrictUuidPipe implements PipeTransform<unknown, string | undefined> {
  constructor(private readonly options: { optional?: boolean; field?: string } = {}) {}

  transform(value: unknown): string | undefined {
    if (value === undefined || value === null || value === "") {
      if (this.options.optional) return undefined;
      throw this.fail("is required");
    }
    if (!isStrictUuid(value)) throw this.fail("must be a UUID string");
    return value;
  }

  private fail(message: string) {
    const field = this.options.field ?? "id";
    return new ValidationAppError([{ field, code: "INVALID_UUID", message: `${field} ${message}.` }]);
  }
}

/** Rejects arrays/objects/non-strings; trims and bounds length. Optional by default is off. */
@Injectable()
export class StrictStringPipe implements PipeTransform<unknown, string | undefined> {
  constructor(private readonly options: { optional?: boolean; field?: string; maxLength?: number; allowed?: readonly string[] } = {}) {}

  transform(value: unknown): string | undefined {
    const field = this.options.field ?? "value";
    if (value === undefined || value === null || value === "") {
      if (this.options.optional) return undefined;
      throw new ValidationAppError([{ field, code: "REQUIRED", message: `${field} is required.` }]);
    }
    if (typeof value !== "string") {
      throw new ValidationAppError([{ field, code: "INVALID_STRING", message: `${field} must be a string.` }]);
    }
    if (value.length > (this.options.maxLength ?? 200)) {
      throw new ValidationAppError([{ field, code: "TOO_LONG", message: `${field} is too long.` }]);
    }
    if (this.options.allowed && !this.options.allowed.includes(value)) {
      throw new ValidationAppError([{ field, code: "NOT_ALLOWED", message: `${field} is not an allowed value.` }]);
    }
    return value;
  }
}

/** A plain `YYYY-MM-DD` calendar date string (rejects arrays/objects and impossible dates). */
@Injectable()
export class StrictIsoDatePipe implements PipeTransform<unknown, string | undefined> {
  constructor(private readonly options: { optional?: boolean; field?: string } = {}) {}

  transform(value: unknown): string | undefined {
    const field = this.options.field ?? "date";
    if (value === undefined || value === null || value === "") {
      if (this.options.optional) return undefined;
      throw new ValidationAppError([{ field, code: "REQUIRED", message: `${field} is required.` }]);
    }
    if (!isCalendarDate(value)) {
      throw new ValidationAppError([{ field, code: "INVALID_DATE", message: `${field} must be a YYYY-MM-DD date.` }]);
    }
    return value;
  }
}

/** A plain integer query value within [min, max] (rejects NaN, decimals, arrays/objects). Returns a number. */
@Injectable()
export class StrictIntPipe implements PipeTransform<unknown, number | undefined> {
  constructor(private readonly options: { optional?: boolean; field?: string; min?: number; max?: number } = {}) {}

  transform(value: unknown): number | undefined {
    const field = this.options.field ?? "value";
    if (value === undefined || value === null || value === "") {
      if (this.options.optional) return undefined;
      throw new ValidationAppError([{ field, code: "REQUIRED", message: `${field} is required.` }]);
    }
    const n = typeof value === "number" ? value : typeof value === "string" && /^-?\d{1,15}$/.test(value) ? Number(value) : Number.NaN;
    if (!Number.isInteger(n) || n < (this.options.min ?? Number.MIN_SAFE_INTEGER) || n > (this.options.max ?? Number.MAX_SAFE_INTEGER)) {
      throw new ValidationAppError([{ field, code: "INVALID_INTEGER", message: `${field} must be a whole number in range.` }]);
    }
    return n;
  }
}

/** An Indian financial year label such as `2026-27` (second part must be the following year). */
@Injectable()
export class StrictFinancialYearPipe implements PipeTransform<unknown, string | undefined> {
  constructor(private readonly options: { optional?: boolean; field?: string } = {}) {}

  transform(value: unknown): string | undefined {
    const field = this.options.field ?? "financialYear";
    if (value === undefined || value === null || value === "") {
      if (this.options.optional) return undefined;
      throw new ValidationAppError([{ field, code: "REQUIRED", message: `${field} is required.` }]);
    }
    const match = typeof value === "string" ? /^(\d{4})-(\d{2})$/.exec(value) : null;
    if (!match || (Number(match[1]) + 1) % 100 !== Number(match[2]) || Number(match[1]) < 1990 || Number(match[1]) > 2200) {
      throw new ValidationAppError([{ field, code: "INVALID_FINANCIAL_YEAR", message: `${field} must look like 2026-27.` }]);
    }
    return value as string;
  }
}
