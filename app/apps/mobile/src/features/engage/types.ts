/** Shapes returned by /experience/* (verified against the running API). Only work-appropriate fields are modelled. */

export interface PersonRef {
  id: string;
  legalName: string;
}

/* ---- feed & communities ---- */
export interface FeedComment {
  id: string;
  postId: string;
  employeeId: string;
  body: string;
  createdAt: string;
  employee: PersonRef;
}

export interface FeedPost {
  id: string;
  employeeId: string;
  communityId: string | null;
  body: string;
  fileId: string | null;
  createdAt: string;
  employee: PersonRef;
  file: { id: string; originalName: string; mimeType: string } | null;
  comments: FeedComment[];
  _count: { likes: number };
  /** Whether the signed-in employee has liked this post (server-computed). */
  likedByMe?: boolean;
}

export const COMMUNITY_CATEGORIES = ["General", "Hobby", "Sports", "Wellness", "Learning", "Volunteering"] as const;

export interface Community {
  id: string;
  name: string;
  description: string | null;
  category: string;
  _count: { memberships: number };
  isMember: boolean;
}

/* ---- recognition & rewards ---- */
export const RECOGNITION_VALUES = ["Teamwork", "Innovation", "Customer Focus", "Excellence", "Leadership", "Going the Extra Mile"] as const;
export type RecognitionValue = (typeof RECOGNITION_VALUES)[number];

export interface Recognition {
  id: string;
  fromEmployeeId: string;
  toEmployeeId: string;
  value: string;
  message: string;
  points: number;
  createdAt: string;
  fromEmployee: PersonRef;
  toEmployee: PersonRef;
}

export interface RewardBalance {
  pointsReceived: number;
  pointsSpent: number;
  pointsAvailable: number;
}

export interface RewardItem {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number;
  active: boolean;
}

export interface Redemption {
  id: string;
  rewardItemId: string;
  pointsSpent: number;
  status: "Requested" | "Fulfilled" | "Cancelled" | string;
  decisionNote: string | null;
  createdAt: string;
  rewardItem: { id: string; name: string; pointsCost: number };
}

/* ---- surveys ---- */
export interface SurveyQuestion {
  id: string;
  text: string;
  type: "Rating" | "Text" | string;
  sortOrder: number;
}

export interface Survey {
  id: string;
  title: string;
  description: string | null;
  type: "Standard" | "Pulse" | string;
  isAnonymous: boolean;
  status: "Published" | "Closed" | string;
  publishedAt: string | null;
  closesAt: string | null;
  questions: SurveyQuestion[];
  hasResponded: boolean;
}

/* ---- events, wellness, milestones, culture ---- */
export interface ExperienceEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  startAt: string;
  status: string;
  _count: { rsvps: number };
}

export type RsvpResponse = "Going" | "Interested" | "Declined";
export interface EventRsvp {
  id: string;
  eventId: string;
  response: RsvpResponse;
}

export interface WellnessProgram {
  id: string;
  title: string;
  description: string | null;
  category: "Fitness" | "MentalHealth" | "Nutrition" | "Other" | string;
  startDate: string;
  endDate: string | null;
  _count: { enrollments: number };
  isEnrolled: boolean;
}

export interface Milestone {
  id: string;
  employeeId: string;
  milestoneType: "Birthday" | "WorkAnniversary" | string;
  milestoneYears: number | null;
  celebratedOn: string;
  message: string;
  /** The API also sends employeeCode here; it is deliberately not modelled or shown. */
  employee: PersonRef;
}

export interface CultureItem {
  id: string;
  title: string;
  category: "Value" | "Story" | "Photo" | "Video" | string;
  body: string | null;
  fileId: string | null;
  createdAt: string;
}
