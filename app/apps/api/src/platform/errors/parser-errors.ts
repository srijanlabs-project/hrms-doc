/**
 * Recognises request-body failures raised by Express's body parsers before any controller runs, and returns the
 * 4xx status they deserve (otherwise they would surface as a 500):
 *  - body-parser/raw-body errors carry `status`/`statusCode` plus a string `type` (entity.too.large -> 413,
 *    charset.unsupported / encoding.unsupported -> 415, entity.parse.failed -> 400, ...);
 *  - a corrupt gzip/deflate body surfaces as a raw zlib error (`code` Z_DATA_ERROR, Z_BUF_ERROR, ...) with no status.
 * Returns null for anything else.
 */
export function bodyParserErrorStatus(exception: unknown): number | null {
  if (typeof exception !== "object" || exception === null) return null;
  const e = exception as { status?: unknown; statusCode?: unknown; type?: unknown; code?: unknown };
  const status = typeof e.status === "number" ? e.status : typeof e.statusCode === "number" ? e.statusCode : undefined;
  if (status !== undefined && status >= 400 && status < 500 && typeof e.type === "string") return status;
  if (typeof e.code === "string" && /^Z_(DATA|BUF|STREAM|MEM|VERSION)_ERROR$/.test(e.code)) return 400;
  return null;
}
