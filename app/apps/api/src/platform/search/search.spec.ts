import type { Prisma } from "@prisma/client";
import type { RequestContextService } from "../context/request-context.service";
import type { PrismaService } from "../prisma/prisma.service";
import { SearchRepository } from "./search.repository";
import { SearchService } from "./search.service";

function repoWith(rows: unknown[]) {
  const queries: Prisma.Sql[] = [];
  const tx = { $queryRaw: jest.fn().mockImplementation((q: Prisma.Sql) => (queries.push(q), Promise.resolve(rows))) };
  const prisma = { withTenant: (_t: string, fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaService;
  return { repo: new SearchRepository(prisma), queries };
}

describe("SearchRepository.searchEmployees", () => {
  const row = { id: "e1", legal_name: "Asha Rao", employee_code: "E001", designation: "Engineer", department: "Platform" };

  it("never matches deleted employees and restricts non-HR callers to Active employees", async () => {
    const { repo, queries } = repoWith([row]);
    await repo.searchEmployees("t1", "asha");
    const sql = queries[0]!.sql;
    expect(sql).toContain("e.deleted_at IS NULL");
    expect(sql).toContain("e.status = 'Active'");
  });

  it("lets HR callers see non-active employees, but still never deleted ones", async () => {
    const { repo, queries } = repoWith([row]);
    await repo.searchEmployees("t1", "asha", { includeNonActive: true });
    const sql = queries[0]!.sql;
    expect(sql).toContain("e.deleted_at IS NULL");
    expect(sql).not.toContain("e.status = 'Active'");
  });

  it("returns only directory fields: name, code, designation, department — no salary, exit or contact data", async () => {
    const { repo, queries } = repoWith([row]);
    const [result] = await repo.searchEmployees("t1", "asha");
    expect(result).toEqual({
      type: "Employee",
      id: "e1",
      label: "Asha Rao",
      snippet: "E001 · Engineer · Platform",
      code: "E001",
      designation: "Engineer",
      department: "Platform",
    });
    const sql = queries[0]!.sql.toLowerCase();
    for (const forbidden of ["salary", "ctc", "personal_email", "phone", "last_working_day", "exit_reason", "date_of_birth", "bank"]) {
      expect(sql).not.toContain(forbidden);
    }
  });

  it("only searches published, non-archived announcements and non-deleted departments", async () => {
    const { repo, queries } = repoWith([]);
    await repo.searchAnnouncements("t1", "policy");
    await repo.searchDepartments("t1", "eng");
    expect(queries[0]!.sql).toContain("status = 'Published'");
    expect(queries[0]!.sql).toContain("archived_at IS NULL");
    expect(queries[1]!.sql).toContain("deleted_at IS NULL");
  });
});

describe("SearchService", () => {
  function service(roles: string[]) {
    const repository = {
      searchEmployees: jest.fn().mockResolvedValue([]),
      searchDepartments: jest.fn().mockResolvedValue([]),
      searchAnnouncements: jest.fn().mockResolvedValue([]),
    };
    const ctx = { store: { tenantId: "t1" }, roles, correlationId: "c" } as unknown as RequestContextService;
    return { svc: new SearchService(repository as unknown as SearchRepository, ctx), repository };
  }

  it("excludes non-active employees for a plain employee or manager", async () => {
    for (const roles of [["employee"], ["manager"], ["sales_lead"]]) {
      const { svc, repository } = service(roles);
      await svc.search("asha");
      expect(repository.searchEmployees).toHaveBeenCalledWith("t1", "asha", { includeNonActive: false });
    }
  });

  it("includes non-active employees for HR callers", async () => {
    for (const roles of [["hr_ops"], ["org_admin"]]) {
      const { svc, repository } = service(roles);
      await svc.search("asha");
      expect(repository.searchEmployees).toHaveBeenCalledWith("t1", "asha", { includeNonActive: true });
    }
  });

  it("rejects too-short queries", async () => {
    await expect(service(["employee"]).svc.search("a")).rejects.toThrow(/invalid/i);
  });
});
