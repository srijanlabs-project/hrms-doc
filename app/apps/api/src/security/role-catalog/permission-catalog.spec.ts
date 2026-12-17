import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_TIER_PERMISSION_CODES, ENFORCED_PERMISSION_CODES, SUGGESTED_PERMISSIONS, isAdminTierPermission } from "./permission-catalog";

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return controllerFiles(full);
    return name.endsWith(".controller.ts") ? [full] : [];
  });
}

describe("permission catalog", () => {
  it("lists every code any controller enforces with @RequiresPermission, and nothing unused", () => {
    const used = new Set<string>();
    for (const file of controllerFiles(join(__dirname, "../.."))) {
      for (const m of readFileSync(file, "utf8").matchAll(/@RequiresPermission\(\s*"([^"]+)"\s*\)/g)) used.add(m[1]!);
    }
    expect([...used].sort()).toEqual([...ENFORCED_PERMISSION_CODES].sort());
  });

  it("has unique, well-formed codes", () => {
    const codes = SUGGESTED_PERMISSIONS.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toMatch(/^[a-z][a-z0-9_.-]*$/);
  });

  it("classifies admin-tier permissions by code or by an Administration category", () => {
    expect(ADMIN_TIER_PERMISSION_CODES).toEqual(expect.arrayContaining(["user.roles.change", "backup.restore"]));
    expect(isAdminTierPermission({ code: "backup.restore", category: "x" })).toBe(true);
    expect(isAdminTierPermission({ code: "custom.thing", category: " Administration " })).toBe(true);
    expect(isAdminTierPermission({ code: "leave.approve", category: "Leave" })).toBe(false);
  });
});
