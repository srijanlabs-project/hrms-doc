import type { AttendancePunch } from "@prisma/client";
import type { FlexRepository } from "../../workforce/flex/flex.repository";
import type { AttendanceRepository } from "../attendance.repository";
import type { AttendancePunchRepository } from "./attendance-punch.repository";
import { PunchRecorderService } from "./punch-recorder.service";

const at = (iso: string) => new Date(iso);
const punch = (direction: string, iso: string): AttendancePunch =>
  ({ id: `${direction}-${iso}`, direction, punchedAt: at(iso), employeeId: "e1" }) as unknown as AttendancePunch;

function setup(existing: AttendancePunch[]) {
  const store = [...existing];
  const punches = {
    findLatestForEmployee: jest.fn(async (_t: string, _e: string, before?: Date) =>
      [...store].filter((p) => !before || p.punchedAt <= before).sort((a, b) => b.punchedAt.getTime() - a.punchedAt.getTime())[0] ?? null,
    ),
    create: jest.fn(async (_t: string, data: Record<string, unknown>) => {
      const p = { ...data, id: `new-${store.length}` } as unknown as AttendancePunch;
      store.push(p);
      return p;
    }),
    findForEmployeeInRange: jest.fn(async () => [...store].sort((a, b) => a.punchedAt.getTime() - b.punchedAt.getTime())),
  } as unknown as AttendancePunchRepository;
  const attendance = { mark: jest.fn().mockResolvedValue({}) } as unknown as AttendanceRepository;
  const flex = { findActiveForEmployee: jest.fn().mockResolvedValue(null) } as unknown as FlexRepository;
  return { service: new PunchRecorderService(punches, attendance, flex), punches, attendance };
}

describe("PunchRecorderService", () => {
  it("toggles Auto: first punch of the day is In, the next is Out", async () => {
    const { service } = setup([]);
    expect((await service.record("t", "e1", { at: at("2026-12-15T03:30:00Z"), direction: "Auto", source: "Mobile" })).punch.direction).toBe("In");
    expect((await service.record("t", "e1", { at: at("2026-12-15T12:30:00Z"), direction: "Auto", source: "Mobile" })).punch.direction).toBe("Out");
  });

  it("starts a new day with In even if yesterday ended on an unmatched In (forgot to punch out)", async () => {
    const { service } = setup([punch("In", "2026-12-14T12:00:00Z")]);
    const r = await service.record("t", "e1", { at: at("2026-12-15T03:30:00Z"), direction: "Auto", source: "Biometric" });
    expect(r.punch.direction).toBe("In");
  });

  it("collapses a repeat scan inside the debounce window into the original punch", async () => {
    const { service, punches } = setup([punch("In", "2026-12-15T03:30:00Z")]);
    const r = await service.record("t", "e1", { at: at("2026-12-15T03:30:20Z"), direction: "Auto", source: "Biometric" });
    expect(r.deduplicated).toBe(true);
    expect(punches.create).not.toHaveBeenCalled();
  });

  it("still allows an explicit opposite direction inside the window", async () => {
    const { service } = setup([punch("In", "2026-12-15T03:30:00Z")]);
    const r = await service.record("t", "e1", { at: at("2026-12-15T03:30:20Z"), direction: "Out", source: "Mobile" });
    expect(r.deduplicated).toBe(false);
    expect(r.punch.direction).toBe("Out");
  });

  it("rolls a full 9-hour day up to Present with IST in/out times", async () => {
    const { service, attendance } = setup([punch("In", "2026-12-15T03:30:00Z")]);
    await service.record("t", "e1", { at: at("2026-12-15T12:30:00Z"), direction: "Auto", source: "Mobile" });
    const [, , date, status, extra] = (attendance.mark as jest.Mock).mock.calls.at(-1)!;
    expect((date as Date).toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(status).toBe("Present");
    expect(extra).toMatchObject({ checkInTime: "09:00", checkOutTime: "18:00", source: "Mobile" });
  });

  it("marks a day under 4 hours as HalfDay, but an In with no Out yet as Present", async () => {
    const half = setup([punch("In", "2026-12-15T03:30:00Z")]);
    await half.service.record("t", "e1", { at: at("2026-12-15T06:00:00Z"), direction: "Auto", source: "Mobile" });
    expect((half.attendance.mark as jest.Mock).mock.calls.at(-1)![3]).toBe("HalfDay");

    const open = setup([]);
    await open.service.record("t", "e1", { at: at("2026-12-15T03:30:00Z"), direction: "Auto", source: "Mobile" });
    const call = (open.attendance.mark as jest.Mock).mock.calls.at(-1)!;
    expect(call[3]).toBe("Present");
    expect(call[4].checkOutTime).toBeUndefined();
  });
});
