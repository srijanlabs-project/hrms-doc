import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { listCompanies } from "../../lib/api/org-settings";
import { useAuth } from "../auth/AuthProvider";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Employee-facing company profile (read-only): who the company is and its fiscal calendar. Editing lives in Organization Settings. */
export function CompanyPage() {
  const { user } = useAuth();
  const companies = useQuery({ queryKey: ["companies"], queryFn: listCompanies });
  const canEdit = user?.roles.some((r) => r === "org_admin" || r === "hr_ops");

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Company</h1>
          <p className="text-ink-muted">About your organization.</p>
        </div>
        {canEdit && (
          <Link to="/organization" className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-canvas">
            Manage in Organization Settings
          </Link>
        )}
      </header>

      {companies.isLoading && <p className="text-ink-faint">Loading company details…</p>}
      {companies.isError && <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load company details.</p>}
      {companies.data?.length === 0 && (
        <Card>
          <p className="text-ink-faint">No company profile has been set up yet.</p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {companies.data?.map((c) => {
          const accent = c.primaryColor && HEX_COLOR.test(c.primaryColor) ? c.primaryColor : "#0f766e";
          const parent = companies.data?.find((p) => p.id === c.parentCompanyId);
          return (
            <Card key={c.id}>
              <div className="flex items-start gap-4">
                <span
                  aria-hidden
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  {c.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">{c.name}</h2>
                  {c.tagline && <p className="text-ink-muted">{c.tagline}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={c.status === "Active" ? "positive" : "neutral"}>{c.status}</Badge>
                    <span className="font-mono text-xs text-ink-faint">{c.code}</span>
                  </div>
                </div>
              </div>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-ink-muted">Financial year starts</dt>
                  <dd>{MONTHS[c.fiscalYearStartMonth - 1] ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-ink-muted">Part of</dt>
                  <dd>{parent ? parent.name : "—"}</dd>
                </div>
              </dl>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
