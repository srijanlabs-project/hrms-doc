import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Response } from "express";
import { GraphQLError } from "graphql";
import { RequestContextService } from "../context/request-context.service";
import { safeErrorStack, sanitizeForLog } from "../security/log-mask";
import { AppError } from "./app-error";
import { bodyParserErrorStatus } from "./parser-errors";
import { mapPrismaError } from "./prisma-error-mapper";
import { renderAppError } from "./render-error";

/**
 * Renders every thrown error as the canonical envelope from
 * docs/07-appendices/17-error-payload-schema-and-recovery-patterns.md §4.
 * AppError subclasses map directly; anything else (framework HttpException,
 * or a truly unhandled bug) is normalized so the response shape never leaks
 * stack traces or internals to the caller — full detail goes to the log only.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("AllExceptionsFilter");

  constructor(private readonly requestContext: RequestContextService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const correlationId = this.requestContext.correlationId;
    const appError = this.normalize(exception, correlationId);

    if (appError.severity === "critical" || appError.httpStatus >= 500) {
      // Never log exception.stack directly: for Prisma/driver errors its message embeds the query arguments (request
      // bodies). safeErrorStack keeps the frames but drops data-bearing messages and scrubs credential-like text.
      this.logger.error(`[${sanitizeForLog(correlationId, 64)}] ${appError.code} ${sanitizeForLog(appError.message, 300)}`, safeErrorStack(exception));
    }

    // GraphQL requests share this global filter too — host.switchToHttp()
    // resolves the resolver's args/context, not the Express response, so
    // res.status(...) would crash. Hand the normalized error back to Apollo
    // as a GraphQLError instead of writing an HTTP response; REST requests
    // are unaffected by this branch.
    if (host.getType<string>() === "graphql") {
      throw new GraphQLError(appError.message, {
        extensions: {
          errorRef: appError.errorRef,
          code: appError.code,
          category: appError.category,
          severity: appError.severity,
          httpStatus: appError.httpStatus,
          userAction: appError.userAction,
          retryable: appError.retryable,
          tenantSafe: appError.tenantSafe,
          correlationId,
          objectRef: appError.objectRef,
          fieldErrors: appError.fieldErrors,
        },
      });
    }

    const response = host.switchToHttp().getResponse<Response>();
    renderAppError(response, appError, correlationId);
  }

  private normalize(exception: unknown, correlationId: string): AppError {
    if (exception instanceof AppError) {
      return exception;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return new AppError({
        errorRef: "ERR-HTTP-001",
        code: `HTTP-${status}`,
        category: status === 401 ? "authentication" : status === 403 ? "authorization" : "validation",
        severity: status >= 500 ? "critical" : "medium",
        httpStatus: status,
        message: exception.message,
        retryable: status >= 500,
        tenantSafe: true,
      });
    }

    // Caller mistakes surfaced by Prisma (bad id, missing reference, duplicate, oversized value) are 4xx, not faults.
    const prismaMapped = mapPrismaError(exception);
    if (prismaMapped) return prismaMapped;
    if (exception instanceof Prisma.PrismaClientValidationError && /Invalid value|Expected|Got invalid value|Argument .* is missing/.test(exception.message)) {
      return new AppError({
        errorRef: "ERR-VALIDATION-001",
        code: "VALIDATION-001",
        category: "validation",
        severity: "low",
        httpStatus: 422,
        message: "One or more values are not valid.",
        retryable: false,
        tenantSafe: true,
      });
    }

    // Body-parser failures (payload too large, bad charset, invalid gzip, malformed JSON) carry their own HTTP status.
    const parserStatus = bodyParserErrorStatus(exception);
    if (parserStatus !== null) {
      return new AppError({
        errorRef: "ERR-HTTP-001",
        code: `HTTP-${parserStatus}`,
        category: "validation",
        severity: "low",
        httpStatus: parserStatus,
        message: parserStatus === 413 ? "The request body is too large." : "The request could not be read.",
        retryable: false,
        tenantSafe: true,
      });
    }

    return new AppError({
      errorRef: "ERR-UNHANDLED-001",
      code: "PLATFORM-001",
      category: "transient-platform",
      severity: "critical",
      httpStatus: 500,
      message: "Something went wrong. Our team has been notified.",
      userAction: "Retry later or contact support with the correlation ID.",
      retryable: true,
      tenantSafe: false,
      details: { correlationId },
    });
  }
}
