import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { SearchResultRow } from "./search.types";

const RESULT_LIMIT_PER_ENTITY = 10;

/**
 * "Search engine" catalog gap closure — Postgres full-text search against
 * the generated tsvector+GIN "search_vector" column added to employees/
 * departments/announcements in the same migration that created this module.
 * Prisma doesn't model tsvector natively, so these are raw SQL queries
 * (never through the generated Prisma Client's typed API for this one
 * column) — everything else about tenant scoping still goes through
 * PrismaService.withTenant exactly like every other repository.
 */
@Injectable()
export class SearchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Employee directory search: name, code, designation, department only. Deleted employees never match.
   * Unless `includeNonActive` (HR callers), only Active employees match — separated, archived, suspended and
   * not-yet-active people are not part of the colleague directory.
   */
  async searchEmployees(tenantId: string, query: string, opts: { includeNonActive?: boolean } = {}): Promise<SearchResultRow[]> {
    const statusFilter = opts.includeNonActive ? Prisma.empty : Prisma.sql`AND e.status = 'Active'`;
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.$queryRaw<{ id: string; legal_name: string; employee_code: string; designation: string | null; department: string | null }[]>(Prisma.sql`
        SELECT e.id, e.legal_name, e.employee_code, dg.title AS designation, dp.name AS department
        FROM employees e
        LEFT JOIN designations dg ON dg.id = e.designation_id AND dg.tenant_id = e.tenant_id
        LEFT JOIN departments dp ON dp.id = e.department_id AND dp.tenant_id = e.tenant_id
        WHERE e.tenant_id = ${tenantId}::uuid AND e.deleted_at IS NULL ${statusFilter}
          AND e.search_vector @@ plainto_tsquery('english', ${query})
        LIMIT ${RESULT_LIMIT_PER_ENTITY}
      `),
    );
    return rows.map((r) => ({
      type: "Employee" as const,
      id: r.id,
      label: r.legal_name,
      snippet: [r.employee_code, r.designation, r.department].filter(Boolean).join(" · "),
      code: r.employee_code,
      designation: r.designation,
      department: r.department,
    }));
  }

  async searchDepartments(tenantId: string, query: string): Promise<SearchResultRow[]> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.$queryRaw<{ id: string; name: string; code: string }[]>(Prisma.sql`
        SELECT id, name, code
        FROM departments
        WHERE tenant_id = ${tenantId}::uuid AND deleted_at IS NULL AND search_vector @@ plainto_tsquery('english', ${query})
        LIMIT ${RESULT_LIMIT_PER_ENTITY}
      `),
    );
    return rows.map((r) => ({ type: "Department" as const, id: r.id, label: r.name, snippet: r.code }));
  }

  async searchAnnouncements(tenantId: string, query: string): Promise<SearchResultRow[]> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.$queryRaw<{ id: string; title: string; body: string }[]>(Prisma.sql`
        SELECT id, title, body
        FROM announcements
        WHERE tenant_id = ${tenantId}::uuid AND status = 'Published' AND archived_at IS NULL AND search_vector @@ plainto_tsquery('english', ${query})
        LIMIT ${RESULT_LIMIT_PER_ENTITY}
      `),
    );
    return rows.map((r) => ({ type: "Announcement" as const, id: r.id, label: r.title, snippet: r.body.slice(0, 140) }));
  }
}
