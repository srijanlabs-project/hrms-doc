/** Shapes returned by /performance/* and /learning/* (verified against the running API). */

export interface KeyResult {
  id: string;
  goalId: string;
  title: string;
  targetValue: number;
  currentValue: number;
  unit: string | null;
}

export interface Goal {
  id: string;
  employeeId: string;
  /** Present on the manager "team" listing. */
  employee?: { id: string; legalName: string; employeeCode: string } | null;
  periodYear: number;
  title: string;
  description: string | null;
  weight: number;
  progress: number;
  progressNote: string | null;
  dueDate: string | null;
  status: string; // Active | Completed | Closed
  createdAt: string;
  keyResults: KeyResult[];
}

export interface Person {
  id: string;
  legalName: string;
  employeeCode: string;
}

export interface Appraisal {
  id: string;
  employeeId: string;
  employee: Person & { managerId: string | null };
  periodYear: number;
  status: string; // Draft | SelfSubmitted | ManagerReviewed | Finalized
  selfRating: number | null;
  selfComments: string | null;
  selfSubmittedAt: string | null;
  managerRating: number | null;
  managerComments: string | null;
  managerSubmittedAt: string | null;
  finalizedAt: string | null;
  calibratedRating: number | null;
}

export interface FeedbackPendingRequest {
  id: string;
  category: string;
  campaign: { id: string; cycleYear: number; subjectEmployee: { id: string; legalName: string } };
}

export interface FeedbackSummary {
  id: string;
  cycleYear: number;
  closedAt: string | null;
  responseCount: number;
  averageRating: number | null;
  strengths: string[];
  developmentAreas: string[];
}

export interface PipObjective {
  id: string;
  title: string;
  targetDate: string | null;
  status: "NotStarted" | "Completed";
  completedAt: string | null;
}

export interface Pip {
  id: string;
  employeeId: string;
  employee: Person & { managerId: string | null };
  reason: string;
  startDate: string;
  endDate: string;
  status: "Active" | "Completed" | "Extended" | "Failed";
  outcomeNotes: string | null;
  closedAt: string | null;
  objectives: PipObjective[];
}

export interface CheckIn {
  id: string;
  employeeId: string;
  employee: Person;
  managerId: string;
  manager: Person;
  scheduledDate: string;
  agenda: string | null;
  managerNotes: string | null;
  employeeNotes: string | null;
  status: "Scheduled" | "Completed" | "Cancelled";
  completedAt: string | null;
}

export interface AgendaItem {
  id: string;
  checkInId: string;
  topic: string;
  addedByEmployeeId: string;
  isDiscussed: boolean;
  discussedAt: string | null;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  durationHours: number;
  isMandatory: boolean;
  recurrenceMonths: number | null;
  passingScore: number | null;
  skillTags: string[];
  status: string;
}

export interface Enrollment {
  id: string;
  employeeId: string;
  courseId: string;
  course: { id: string; title: string; durationHours: number; isMandatory: boolean; passingScore: number | null; skillTags: string[] };
  status: string; // Enrolled | Overdue | Completed | Withdrawn
  dueDate: string | null;
  assessmentScore: number | null;
  assessmentMaxScore: number | null;
  assessmentPassed: boolean | null;
  completedAt: string | null;
}

export interface TeamEnrollment extends Enrollment {
  employee: Person;
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  options: string[];
  points: number;
}

export interface CertCatalog {
  id: string;
  code: string;
  name: string;
  issuer: string | null;
  validityMonths: number | null;
  isMandatory: boolean;
  isActive: boolean;
}

export interface CertRecord {
  id: string;
  certificateNumber: string | null;
  issueDate: string;
  expiryDate: string | null;
  status: string; // Active | Expired | Revoked …
  verifiedAt: string | null;
  revokedReason: string | null;
  certification: { id: string; code: string; name: string; issuer: string | null; isMandatory: boolean };
}

export interface LearningPath {
  id: string;
  title: string;
  description: string | null;
  status: string;
  courses: { id: string; sequenceOrder: number; course: { id: string; title: string; durationHours: number } }[];
}

export interface PathProgress {
  path: LearningPath;
  completedCourses: number;
  totalCourses: number;
  isComplete: boolean;
}

export interface SkillSummary {
  developedSkillTags: string[];
  recommendedCourses: { id: string; title: string; skillTags: string[] }[];
  skillGaps: { skillName: string; currentLevel: string; targetLevel: string; coursesToClose: { id: string; title: string }[] }[];
}

export interface RosterMember {
  id: string;
  legalName: string;
  employeeCode: string;
  status: string;
  department: string | null;
}
