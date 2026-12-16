import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import { daysFromToday, retryUnlessForbidden } from "./shared";
import type { CertCatalog, CertRecord, Course, Enrollment, LearningPath, PathProgress, SkillSummary, TeamEnrollment } from "./types";

/** Every learning query lives under this prefix so any mutation can refresh the lot with one invalidation. */
export const LEARN_KEY = ["growth", "learning"];

const q = <T>(key: string, path: string, enabled = true) => ({ queryKey: [...LEARN_KEY, key], queryFn: () => apiGet<T>(path), enabled, retry: retryUnlessForbidden });

export const useEnrollments = () => useQuery(q<Enrollment[]>("enrollments", "/learning/enrollments/my"));
export const useCourses = () => useQuery({ ...q<Course[]>("courses", "/learning/courses"), staleTime: 60_000 });
export const useTeamEnrollments = (enabled: boolean) => useQuery(q<TeamEnrollment[]>("team", "/learning/enrollments/team", enabled));
export const useSkills = () => useQuery(q<SkillSummary>("skills", "/learning/skill-development/mine"));
export const useMyCerts = () => useQuery(q<CertRecord[]>("certs", "/learning/certifications/my"));
export const useCertCatalog = (enabled = true) => useQuery({ ...q<CertCatalog[]>("cert-catalog", "/learning/certifications/catalog", enabled), staleTime: 60_000 });
export const usePathCatalog = () => useQuery(q<LearningPath[]>("paths", "/learning/paths"));
export const useMyPaths = () => useQuery(q<PathProgress[]>("paths-mine", "/learning/paths/mine"));

export const isActive = (e: Enrollment) => e.status === "Enrolled" || e.status === "Overdue";
export const hasQuiz = (e: Enrollment) => e.course.passingScore !== null;

export const fmtHours = (h: number) => `${h} ${h === 1 ? "hour" : "hours"}`;

export function scorePct(e: Pick<Enrollment, "assessmentScore" | "assessmentMaxScore">): number | null {
  return e.assessmentScore !== null && e.assessmentMaxScore ? Math.round((e.assessmentScore / e.assessmentMaxScore) * 100) : null;
}

/** Display status for a certification: expiry is derived client-side so a lapsed record reads correctly between server sweeps. */
export function certState(r: CertRecord): { label: string; tone: "green" | "amber" | "red" | "gray" } {
  if (r.status === "Revoked") return { label: "Revoked", tone: "red" };
  const d = daysFromToday(r.expiryDate);
  if (r.status === "Expired" || (d !== null && d < 0)) return { label: "Expired", tone: "red" };
  if (d !== null && d <= 60) return { label: d === 0 ? "Expires today" : `Expires in ${d}d`, tone: "amber" };
  return { label: r.status === "Active" ? "Active" : r.status, tone: r.status === "Active" ? "green" : "gray" };
}
