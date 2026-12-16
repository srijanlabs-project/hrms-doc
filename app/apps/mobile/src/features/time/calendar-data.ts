import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import { useCaps } from "./time-shared";

export type DayType = "Working" | "Holiday" | "Weekend" | "Shutdown";
export interface CalendarDay { id: string; date: string; dayType: DayType; label: string | null }
export interface WorkCalendar { id: string; code: string; name: string; status: string; days: CalendarDay[] }
interface Assignment { id: string; calendarId: string; scope: "Tenant" | "LegalEntity" | "Department" | "State"; scopeId: string | null; scopeState: string | null; createdAt: string }

/** What the signed-in employee is scoped to — only the fields the calendar lookup needs. */
interface Scope { departmentId: string | null; state: string | null }

/**
 * Mirrors the server (WorkCalendarRepository.findEffectiveCalendarId): a Published calendar assigned to the employee's
 * department wins, then their state, then the tenant-wide default. Latest assignment wins within a scope.
 * When nothing is assigned we fall back to the only published calendar, else null.
 */
export function resolveCalendar(calendars: WorkCalendar[], assignments: Assignment[], scope: Scope): { calendar: WorkCalendar | null; how: "assigned" | "fallback" | "none" } {
  const published = new Map(calendars.filter((c) => c.status === "Published").map((c) => [c.id, c]));
  const latest = (pred: (a: Assignment) => boolean) =>
    assignments
      .filter((a) => pred(a) && published.has(a.calendarId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const hit =
    (scope.departmentId ? latest((a) => a.scope === "Department" && a.scopeId === scope.departmentId) : undefined) ??
    (scope.state ? latest((a) => a.scope === "State" && a.scopeState === scope.state) : undefined) ??
    latest((a) => a.scope === "Tenant");
  if (hit) return { calendar: published.get(hit.calendarId)!, how: "assigned" };
  const only = [...published.values()];
  if (only.length === 1) return { calendar: only[0]!, how: "fallback" };
  return { calendar: null, how: "none" };
}

export function useMyCalendar(enabled = true) {
  const { me } = useCaps();
  const employeeId = me?.employee.id;
  const deptName = me?.employee.department ?? null;

  return useQuery({
    queryKey: ["time", "holidays", employeeId],
    enabled: enabled && !!employeeId,
    queryFn: async () => {
      const [calendars, assignments] = await Promise.all([apiGet<WorkCalendar[]>("/org/work-calendars"), apiGet<Assignment[]>("/org/work-calendars/assignments")]);
      // Scope lookups are best-effort: if either is unavailable we still resolve via the tenant-wide default.
      const scope: Scope = { departmentId: null, state: null };
      await Promise.all([
        (async () => {
          try {
            const people = await apiGet<{ id: string; departmentId: string | null }[]>("/people/employees");
            scope.departmentId = people.find((p) => p.id === employeeId)?.departmentId ?? null;
          } catch {
            /* ignore */
          }
        })(),
        (async () => {
          try {
            const d = await apiGet<{ personalDetail: { currentState: string | null } | null }>(`/people/employees/${employeeId}/personal-detail`);
            scope.state = d.personalDetail?.currentState ?? null;
          } catch {
            /* ignore */
          }
        })(),
      ]);
      return { ...resolveCalendar(calendars, assignments, scope), deptName, calendarCount: calendars.length };
    },
  });
}

