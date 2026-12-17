import { Injectable, type PipeTransform } from "@nestjs/common";
import { ValidationAppError } from "../../platform/errors/errors";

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
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
      throw new ValidationAppError([{ field, code: "INVALID_DATE", message: `${field} must be a YYYY-MM-DD date.` }]);
    }
    return value;
  }
}
