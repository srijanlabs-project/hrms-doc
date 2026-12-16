import { Injectable } from "@nestjs/common";
import type { BiometricVendorAdapter, NormalizedBiometricEvent, ParsedPush } from "./biometric-adapter";

/** ISAPI AccessControllerEvent minor codes for a *successful* identity check, and the mode each proves. */
const SUCCESS_SUB_EVENTS: Record<number, string> = { 1: "Card", 25: "Password", 38: "Fingerprint", 75: "Face" };
/** Known *failed* checks — never become punches. */
const FAILED_SUB_EVENTS = new Set([2, 3, 4, 5, 39, 76]);

const ATTENDANCE_STATUS_DIRECTION: Record<string, "In" | "Out"> = {
  checkIn: "In",
  checkOut: "Out",
  breakIn: "In",
  breakOut: "Out",
  overTimeIn: "In",
  overTimeOut: "Out",
};

/**
 * Hikvision DS-K1T-series terminals in "HTTP listening" mode POST each access
 * event to a URL. Depending on firmware the body is either plain JSON or
 * multipart/form-data with the JSON in an `event_log` text field next to the
 * captured photo — both land here as an object (multipart text fields arrive
 * as strings, so `event_log` is parsed when present).
 *
 * NOTE: sub-event codes are from Hikvision's public ISAPI docs; confirm them
 * against the first real device's output (the raw payload of every push is
 * stored in BiometricEvent.raw precisely so this can be checked and tuned).
 */
@Injectable()
export class HikvisionAdapter implements BiometricVendorAdapter {
  readonly vendor = "Hikvision";

  parse(body: unknown): ParsedPush {
    const payload = this.unwrap(body);
    if (!payload || typeof payload !== "object") return { events: [], ignored: 1 };
    const root = payload as Record<string, unknown>;

    const detail = root.AccessControllerEvent as Record<string, unknown> | undefined;
    if (root.eventType !== "AccessControllerEvent" || !detail) return { events: [], ignored: 1 };

    const employeeNo = String(detail.employeeNoString ?? detail.employeeNo ?? "").trim();
    if (!employeeNo) return { events: [], ignored: 1 };

    const subEventType = typeof detail.subEventType === "number" ? detail.subEventType : undefined;
    if (subEventType !== undefined && FAILED_SUB_EVENTS.has(subEventType)) return { events: [], ignored: 1 };

    const eventTime = new Date(String(root.dateTime ?? ""));
    if (Number.isNaN(eventTime.getTime())) return { events: [], ignored: 1 };

    const event: NormalizedBiometricEvent = {
      employeeNo,
      eventTime,
      verifyMode: (subEventType !== undefined && SUCCESS_SUB_EVENTS[subEventType]) || this.modeFromCurrentVerifyMode(detail.currentVerifyMode),
      direction: ATTENDANCE_STATUS_DIRECTION[String(detail.attendanceStatus ?? "")],
      raw: payload,
    };
    return { events: [event], ignored: 0 };
  }

  private unwrap(body: unknown): unknown {
    if (body && typeof body === "object" && "event_log" in (body as object)) {
      const log = (body as Record<string, unknown>).event_log;
      if (typeof log === "string") {
        try {
          return JSON.parse(log);
        } catch {
          return null;
        }
      }
      return log;
    }
    return body;
  }

  private modeFromCurrentVerifyMode(mode: unknown): string | undefined {
    const m = String(mode ?? "").toLowerCase();
    if (m.includes("face")) return "Face";
    if (m.includes("fp") || m.includes("finger")) return "Fingerprint";
    if (m.includes("card")) return "Card";
    if (m.includes("pw") || m.includes("pass")) return "Password";
    return undefined;
  }
}
