import { apiGet } from "@/lib/api/client";

/** Work-appropriate subset of an employee. Nothing personal (DOB, phone, personal email) ever leaves loadPeople(). */
export interface Person {
  id: string;
  code: string;
  name: string;
  department: string | null;
  designation: string | null;
  managerId: string | null;
}

interface RawEmployee {
  id: string;
  employeeCode: string;
  legalName: string;
  preferredName: string | null;
  status: string;
  managerId: string | null;
  designationId: string | null;
  department: { name: string } | null;
}
interface RawDesignation { id: string; title: string }

const HIDDEN = new Set(["Draft", "Separated", "Archived"]);

/**
 * GET /people/employees returns the full HR record to every signed-in user, so only the work fields
 * above are copied out inside this loader — personal data never reaches component state or the query cache.
 * Used by the org chart (detail sheet).
 */
export async function loadPeople(): Promise<Person[]> {
  const [raw, designations] = await Promise.all([
    apiGet<RawEmployee[]>("/people/employees"),
    apiGet<RawDesignation[]>("/org/designations").catch(() => [] as RawDesignation[]),
  ]);
  const titles = new Map(designations.map((d) => [d.id, d.title]));
  return raw
    .filter((e) => !HIDDEN.has(e.status))
    .map((e) => ({
      id: e.id,
      code: e.employeeCode,
      name: e.preferredName || e.legalName,
      department: e.department?.name ?? null,
      designation: e.designationId ? (titles.get(e.designationId) ?? null) : null,
      managerId: e.managerId,
    }));
}
