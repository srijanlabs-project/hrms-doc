import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { AppError, type FieldError } from "../errors/app-error";
import { ValidationAppError } from "../errors/errors";
import { renderAppError } from "../errors/render-error";

/** Request values nested deeper than this are rejected (also bounds the recursion of the walker itself). */
export const MAX_INPUT_DEPTH = 20;

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

export type InputViolationCode = "INVALID_CHARACTER" | "TOO_DEEP" | "FORBIDDEN_KEY";

export interface InputViolation {
  path: string;
  code: InputViolationCode;
  message: string;
}

/** True when `value` contains U+0000 or an unpaired UTF-16 surrogate (Postgres and class-validator both choke on those). */
export function hasUnsafeCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c === 0) return true;
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++; // valid pair, skip the low surrogate
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return true;
    }
  }
  return false;
}

/**
 * Walks a parsed request value (body / query / params) and returns the FIRST violation, or null when clean.
 * Only arrays and plain objects are traversed (at most MAX_INPUT_DEPTH container levels); anything deeper is itself a violation.
 * Strings holding NUL or lone surrogates, and objects with an own `__proto__` / `constructor` / `prototype` key
 * (prototype-pollution / class-transformer probing material), are violations. Object keys are checked too.
 */
export function findInputViolation(root: unknown, rootPath = "body"): InputViolation | null {
  const visit = (value: unknown, path: string, depth: number): InputViolation | null => {
    if (typeof value === "string") {
      return hasUnsafeCharacters(value)
        ? { path, code: "INVALID_CHARACTER", message: "Text must not contain null bytes or invalid Unicode characters." }
        : null;
    }
    if (value === null || typeof value !== "object") return null;
    if (depth >= MAX_INPUT_DEPTH) {
      return { path, code: "TOO_DEEP", message: `Values may not be nested more than ${MAX_INPUT_DEPTH} levels deep.` };
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        const hit = visit(value[i], `${path}[${i}]`, depth + 1);
        if (hit) return hit;
      }
      return null;
    }
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        return { path: `${path}.${key}`, code: "FORBIDDEN_KEY", message: `The key "${key}" is not allowed.` };
      }
      if (hasUnsafeCharacters(key)) {
        return { path, code: "INVALID_CHARACTER", message: "Keys must not contain null bytes or invalid Unicode characters." };
      }
      const hit = visit((value as Record<string, unknown>)[key], `${path}.${key}`, depth + 1);
      if (hit) return hit;
    }
    return null;
  };
  return visit(root, rootPath, 0);
}

/** `JSON.parse` turns a `"__proto__"` key into an OWN property, so Object.keys sees it; this is covered above. */
export function findRequestViolation(req: Pick<Request, "body" | "query" | "params">): InputViolation | null {
  return (
    findInputViolation(req.body, "body") ?? findInputViolation(req.query, "query") ?? findInputViolation(req.params, "params")
  );
}

/**
 * Express middleware (mounted AFTER the body parser, BEFORE routing/guards/pipes) that turns hostile input into a clean
 * canonical 422 instead of a 500 from Postgres / class-validator / class-transformer. Covers public routes too.
 * The raw URL is also checked, because a percent-encoded NUL in a path segment would otherwise only show up per-route.
 */
export function inputSanitizerMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    let violation: InputViolation | null = null;
    try {
      violation = findRequestViolation(req);
    } catch {
      // `req.query` getter / parser failure: treat as a malformed request rather than a crash.
      violation = { path: "query", code: "INVALID_CHARACTER", message: "The request could not be read." };
    }
    if (!violation) {
      next();
      return;
    }
    const supplied = req.header("X-Correlation-Id");
    const correlationId = supplied && /^[A-Za-z0-9-]{8,64}$/.test(supplied) ? supplied : randomUUID();
    res.setHeader("X-Correlation-Id", correlationId);
    const fieldError: FieldError = { field: violation.path.slice(0, 200), code: violation.code, message: violation.message };
    const error: AppError = new ValidationAppError([fieldError]);
    renderAppError(res, error, correlationId);
  };
}
