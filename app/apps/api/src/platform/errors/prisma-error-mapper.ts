import { Prisma } from "@prisma/client";
import { AppError } from "./app-error";
import { NotFoundAppError, ValidationAppError } from "./errors";

/**
 * Maps Prisma request errors that are the CALLER's mistake (bad id, missing reference, duplicate, oversized value)
 * to the right 4xx envelope instead of a generic 500. Returns null for anything that really is a server fault.
 * Messages are fixed strings: Prisma's own messages embed table/column names and values.
 */
export function mapPrismaError(exception: unknown): AppError | null {
  if (!(exception instanceof Prisma.PrismaClientKnownRequestError)) return null;
  switch (exception.code) {
    // Malformed id (P2023), record not found (P2025), related record not found (P2018).
    case "P2023":
    case "P2025":
    case "P2018":
      return new NotFoundAppError("resource");
    // Foreign key violation: the request names an id that does not exist.
    case "P2003": {
      return new ValidationAppError([{ field: "reference", code: "REFERENCE_NOT_FOUND", message: "A referenced item does not exist." }]);
    }
    // Unique violation that no service translated into a friendlier message.
    case "P2002":
      return new AppError({
        errorRef: "ERR-CONFLICT-001",
        code: "CONFLICT-001",
        category: "state-conflict",
        severity: "low",
        httpStatus: 409,
        message: "An item with the same unique value already exists.",
        userAction: "Change the conflicting value or edit the existing item.",
        retryable: false,
        tenantSafe: true,
      });
    // Value too long (P2000), invalid value for a column type (P2006), data validation (P2007), out of range (P2020).
    case "P2000":
    case "P2006":
    case "P2007":
    case "P2020":
      return new ValidationAppError([{ field: "value", code: "VALUE_NOT_ACCEPTED", message: "One or more values are too long or not valid." }]);
    default:
      return null;
  }
}
