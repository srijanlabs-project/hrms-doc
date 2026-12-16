import { Injectable } from "@nestjs/common";
import type { BiometricVendorAdapter, NormalizedBiometricEvent, ParsedPush } from "./biometric-adapter";

/**
 * Vendor-neutral JSON: a single event or `{ "events": [...] }`, each with an
 * employee number, a timestamp, and optionally a verify mode / direction.
 * Lets any device (or a small bridge script in front of a ZKTeco/eSSL box
 * that can't push HTTP itself) integrate without a dedicated adapter.
 */
@Injectable()
export class GenericAdapter implements BiometricVendorAdapter {
  readonly vendor = "Generic";

  parse(body: unknown): ParsedPush {
    const root = (body ?? {}) as Record<string, unknown>;
    const items: unknown[] = Array.isArray(root.events) ? root.events : Array.isArray(body) ? (body as unknown[]) : [body];

    const events: NormalizedBiometricEvent[] = [];
    let ignored = 0;
    for (const item of items) {
      const e = (item ?? {}) as Record<string, unknown>;
      const employeeNo = String(e.employeeNo ?? e.employeeCode ?? e.employee_no ?? e.personId ?? "").trim();
      const eventTime = new Date(String(e.timestamp ?? e.time ?? e.dateTime ?? e.eventTime ?? ""));
      if (!employeeNo || Number.isNaN(eventTime.getTime())) {
        ignored++;
        continue;
      }
      const direction = e.direction === "In" || e.direction === "Out" ? e.direction : undefined;
      events.push({
        employeeNo,
        eventTime,
        verifyMode: typeof e.verifyMode === "string" ? e.verifyMode : undefined,
        direction,
        raw: item,
      });
    }
    return { events, ignored };
  }
}
