import { Card } from "../../components/ui/Card";
import { CopyButton } from "../biometric/CopyButton";

const EXAMPLE_QUERY = `query {
  employees {
    id
    employeeCode
    legalName
    status
  }
  departments {
    id
    code
    name
  }
  myLeaveRequests {
    id
    leaveType
    startDate
    endDate
    days
    status
  }
}`;

const TYPES: { name: string; query: string; fields: string }[] = [
  { name: "Employee", query: "employees", fields: "id, employeeCode, legalName, preferredName, departmentId, status" },
  { name: "Department", query: "departments", fields: "id, code, name, status, parentDepartmentId" },
  { name: "LeaveRequest", query: "myLeaveRequests", fields: "id, employeeId, leaveType, startDate, endDate, days, status" },
];

/** Help card for the read-only GraphQL endpoint — documentation only, there is nothing to configure. */
export function ApiAccessCard() {
  return (
    <Card title="API access (GraphQL)">
      <div className="space-y-4 text-sm">
        <p className="text-ink-muted">
          Besides the REST API, Staffsy exposes a small <span className="font-medium text-ink">read-only</span> GraphQL endpoint at{" "}
          <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs text-ink">POST /graphql</code> on the same host as the app. It has no mutations or subscriptions.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Query</th>
                <th className="px-3 py-2 font-medium">Fields</th>
              </tr>
            </thead>
            <tbody>
              {TYPES.map((t) => (
                <tr key={t.name} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 font-medium">{t.name}</td>
                  <td className="px-3 py-2 font-mono text-xs">{t.query}</td>
                  <td className="px-3 py-2 font-mono text-xs text-ink-muted">{t.fields}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Example query</span>
            <CopyButton value={EXAMPLE_QUERY} label="Copy query" />
          </div>
          <pre className="overflow-x-auto rounded-lg bg-canvas p-3 font-mono text-xs leading-relaxed">{EXAMPLE_QUERY}</pre>
        </div>

        <ul className="list-disc space-y-1 pl-5 text-ink-muted">
          <li>
            <span className="font-medium text-ink">Authentication</span> is the normal Staffsy session — the same sign-in cookie the web app uses, or the same bearer token the mobile app sends. There are no separate API keys, and you see exactly
            what you would see in the app.
          </li>
          <li>
            <span className="font-medium text-ink">myLeaveRequests</span> returns only the signed-in user's own requests.
          </li>
          <li>
            <span className="font-medium text-ink">Introspection is intentionally off in production</span>, so schema-explorer tools cannot list the types — use the table above as the reference. Queries are limited to a nesting depth of 6.
          </li>
        </ul>
      </div>
    </Card>
  );
}
