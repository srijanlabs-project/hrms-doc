export type Role = string;

export interface Fence {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface PunchRecord {
  id: string;
  punchedAt: string;
  direction: "In" | "Out";
  source: string;
  withinFence: boolean | null;
  flags: string[];
}

export interface AttendanceState {
  date: string;
  serverTime: string;
  geofenceMode: "Enforce" | "Warn" | "Off";
  /** Tenant selfie-on-punch policy. */
  selfieMode?: "Off" | "Optional" | "Required";
  exempt: boolean;
  fences: Fence[];
  nextDirection: "In" | "Out";
  firstIn: string | null;
  lastOut: string | null;
  punches: PunchRecord[];
}

export interface Bootstrap {
  serverTime: string;
  minAppVersion: string | null;
  user: { id: string; email: string; roles: Role[] };
  employee: { id: string; code: string; name: string; department: string | null; status: string };
  capabilities: { isManager: boolean; isHr: boolean; canApprove: boolean; directReports: number };
  counts: { unreadNotifications: number; pendingApprovals: number };
  attendance: AttendanceState;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  linkPath: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface SyncResult {
  serverTime: string;
  notifications: AppNotification[];
  counts: { unreadNotifications: number; pendingApprovals: number };
}

export interface PunchResult {
  punch: PunchRecord & { distanceMeters: number | null; latitude: number | null; longitude: number | null };
  deduplicated: boolean;
  flags: string[];
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: "Policy" | "Event" | "Holiday" | "General" | "Urgent";
  publishedAt: string | null;
}

export interface AttendanceDay {
  id: string;
  date: string;
  status: string;
  source: string;
  checkInTime: string | null;
  checkOutTime: string | null;
}
