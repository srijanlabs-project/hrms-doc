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

  async searchEmployees(tenantId: string, query: string): Promise<SearchResultRow[]> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.$queryRaw<{ id: string; legal_name: string; employee_code: string }[]>(Prisma.sql`
        SELECT id, legal_name, employee_code
        FROM employees
        WHERE tenant_id = ${tenantId}::uuid AND search_vector @@ plainto_tsquery('english', ${query})
        LIMIT ${RESULT_LIMIT_PER_ENTITY}
      `),
    );
    return rows.map((r) => ({ type: "Employee" as const, id: r.id, label: r.legal_name, snippet: r.employee_code }));
  }

  async searchDepartments(tenantId: string, query: string): Promise<SearchResultRow[]> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.$queryRaw<{ id: string; name: string; code: string }[]>(Prisma.sql`
        SELECT id, name, code
        FROM departments
        WHERE tenant_id = ${tenantId}::uuid AND search_vector @@ plainto_tsquery('english', ${query})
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
        WHERE tenant_id = ${tenantId}::uuid AND status = 'Published' AND search_vector @@ plainto_tsquery('english', ${query})
        LIMIT ${RESULT_LIMIT_PER_ENTITY}
      `),
    );
    return rows.map((r) => ({ type: "Announcement" as const, id: r.id, label: r.title, snippet: r.body.slice(0, 140) }));
  }
}
