/** Plain {{mergeField}} substitution. Only own properties resolve — `{{constructor}}` / `{{__proto__}}` stay literal. */
export function renderTemplate(body: string, fields: Record<string, string>): string {
  return body.replace(/{{\s*(\w+)\s*}}/g, (match, key: string) => {
    if (!Object.hasOwn(fields, key)) return match;
    const value = fields[key];
    return typeof value === "string" ? value : value === undefined || value === null ? match : String(value);
  });
}
