import { registerDecorator, type ValidationArguments, type ValidationOptions } from "class-validator";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Parses a strict `YYYY-MM-DD` string into UTC midnight epoch ms, or null if it is not a real calendar date (2026-02-30, month 13, ...). */
export function parseCalendarDate(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = ISO_DATE.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 2026-02-30 over to March 2; round-tripping the parts catches that. setUTCFullYear handles years < 100.
  d.setUTCFullYear(year);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.getTime();
}

/** True when `value` is a real `YYYY-MM-DD` calendar date. */
export function isCalendarDate(value: unknown): value is string {
  return parseCalendarDate(value) !== null;
}

/** True when the date lies within `years` years either side of `now` (calendar-year arithmetic, UTC). */
export function isWithinYearsOf(dateMs: number, years: number, now: Date = new Date()): boolean {
  const lo = new Date(now.getTime());
  lo.setUTCFullYear(lo.getUTCFullYear() - years);
  const hi = new Date(now.getTime());
  hi.setUTCFullYear(hi.getUTCFullYear() + years);
  // Compare whole UTC days so "today +/- 2 years" includes the boundary day regardless of the time of day.
  const floor = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return dateMs >= floor(lo) && dateMs <= floor(hi);
}

export interface CalendarDateOptions {
  /** Also require the date to be within this many years of today (before and after). */
  withinYears?: number;
}

/**
 * A strict `YYYY-MM-DD` calendar date: rejects impossible dates such as 2026-02-30 (which `new Date()` and `@IsDateString`
 * silently accept / roll over) and any time component. `withinYears` additionally bounds it to [today - N y, today + N y],
 * stopping 0000-01-01 / 9999-12-31 style inputs.
 */
export function IsCalendarDate(options: CalendarDateOptions = {}, validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      name: "isCalendarDate",
      target: object.constructor,
      propertyName,
      options: {
        message: options.withinYears
          ? `$property must be a real date in YYYY-MM-DD format within ${options.withinYears} years of today.`
          : "$property must be a real date in YYYY-MM-DD format.",
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          const ms = parseCalendarDate(value);
          if (ms === null) return false;
          return options.withinYears === undefined || isWithinYearsOf(ms, options.withinYears);
        },
      },
    });
  };
}

/** Whole days from `startDate` to `endDate` inclusive, or null when either is not a calendar date. */
export function inclusiveSpanDays(startDate: unknown, endDate: unknown): number | null {
  const a = parseCalendarDate(startDate);
  const b = parseCalendarDate(endDate);
  return a === null || b === null ? null : Math.round((b - a) / DAY_MS) + 1;
}

/**
 * On the END date property: the inclusive span from `startProperty` to this date may not exceed `maxDays`.
 * Passes when either date is itself invalid (IsCalendarDate reports that) or the end precedes the start
 * (the service already rejects that with a business message).
 */
export function MaxDateSpanDays(startProperty: string, maxDays: number, validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      name: "maxDateSpanDays",
      target: object.constructor,
      propertyName,
      constraints: [startProperty, maxDays],
      options: { message: `The period from ${startProperty} to $property may not exceed ${maxDays} days.`, ...validationOptions },
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const [startProp, limit] = args.constraints as [string, number];
          const span = inclusiveSpanDays((args.object as Record<string, unknown>)[startProp], value);
          return span === null || span <= limit;
        },
      },
    });
  };
}
