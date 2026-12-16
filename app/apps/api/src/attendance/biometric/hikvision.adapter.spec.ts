import { GenericAdapter } from "./generic.adapter";
import { HikvisionAdapter } from "./hikvision.adapter";

const hik = new HikvisionAdapter();
const event = (over: Record<string, unknown> = {}, detail: Record<string, unknown> = {}) => ({
  dateTime: "2026-12-15T09:02:11+05:30",
  eventType: "AccessControllerEvent",
  AccessControllerEvent: { majorEventType: 5, subEventType: 75, employeeNoString: "E-1001", currentVerifyMode: "cardOrFaceOrFp", ...detail },
  ...over,
});

describe("HikvisionAdapter", () => {
  it("normalises a face-authentication-passed push", () => {
    const { events, ignored } = hik.parse(event());
    expect(ignored).toBe(0);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ employeeNo: "E-1001", verifyMode: "Face" });
    expect(events[0].eventTime.toISOString()).toBe("2026-12-15T03:32:11.000Z");
  });

  it("maps fingerprint and card successes", () => {
    expect(hik.parse(event({}, { subEventType: 38 })).events[0].verifyMode).toBe("Fingerprint");
    expect(hik.parse(event({}, { subEventType: 1 })).events[0].verifyMode).toBe("Card");
  });

  it("reads the JSON out of a multipart `event_log` text field", () => {
    const { events } = hik.parse({ event_log: JSON.stringify(event()) });
    expect(events[0].employeeNo).toBe("E-1001");
  });

  it("honours an explicit attendanceStatus when the terminal is set up as an in/out reader", () => {
    expect(hik.parse(event({}, { attendanceStatus: "checkOut" })).events[0].direction).toBe("Out");
    expect(hik.parse(event({}, { attendanceStatus: "checkIn" })).events[0].direction).toBe("In");
    expect(hik.parse(event()).events[0].direction).toBeUndefined();
  });

  it("never turns a FAILED match into a punch", () => {
    expect(hik.parse(event({}, { subEventType: 76 }))).toEqual({ events: [], ignored: 1 });
    expect(hik.parse(event({}, { subEventType: 39 }))).toEqual({ events: [], ignored: 1 });
  });

  it("ignores heartbeats, anonymous events, bad timestamps and garbage without throwing", () => {
    expect(hik.parse({ eventType: "heartBeat", dateTime: "2026-12-15T09:00:00+05:30" }).events).toEqual([]);
    expect(hik.parse(event({}, { employeeNoString: "" })).events).toEqual([]);
    expect(hik.parse(event({ dateTime: "not a date" })).events).toEqual([]);
    expect(hik.parse(null).events).toEqual([]);
    expect(hik.parse("garbage").events).toEqual([]);
    expect(hik.parse({ event_log: "{not json" }).events).toEqual([]);
  });
});

describe("GenericAdapter", () => {
  const generic = new GenericAdapter();

  it("accepts a single event, an {events:[]} batch and a bare array", () => {
    const one = { employeeNo: "A1", timestamp: "2026-12-15T09:00:00Z" };
    expect(generic.parse(one).events).toHaveLength(1);
    expect(generic.parse({ events: [one, { ...one, employeeNo: "A2" }] }).events).toHaveLength(2);
    expect(generic.parse([one]).events).toHaveLength(1);
  });

  it("accepts the common aliases and skips malformed rows", () => {
    const r = generic.parse({ events: [{ employeeCode: "B1", time: "2026-12-15T09:00:00Z", direction: "Out" }, { employeeNo: "", timestamp: "x" }] });
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ employeeNo: "B1", direction: "Out" });
    expect(r.ignored).toBe(1);
  });
});
