import { evaluateGeofence, haversineMeters, type FenceShape } from "./geo";

const OFFICE: FenceShape = { id: "f1", name: "HQ", latitude: 12.9716, longitude: 77.5946, radiusMeters: 100 };
/** ~1 m of latitude in degrees, so tests can place points at known distances north of the office. */
const M = 1 / 111_195;
const north = (meters: number) => ({ latitude: OFFICE.latitude + meters * M, longitude: OFFICE.longitude });

const base = { mode: "Enforce" as const, exempt: false, fences: [OFFICE] };

describe("haversineMeters", () => {
  it("is ~0 for the same point and ~111 km per degree of latitude", () => {
    expect(haversineMeters(10, 20, 10, 20)).toBe(0);
    expect(haversineMeters(0, 0, 1, 0)).toBeGreaterThan(111_000);
    expect(haversineMeters(0, 0, 1, 0)).toBeLessThan(111_400);
  });
});

describe("evaluateGeofence", () => {
  it("allows a punch inside the fence", () => {
    const r = evaluateGeofence({ ...base, ...north(40), accuracyMeters: 10 });
    expect(r).toMatchObject({ allowed: true, withinFence: true, fenceId: "f1" });
    expect(r.flags).toEqual([]);
  });

  it("rejects a punch clearly outside the fence under Enforce, naming the site and the gap", () => {
    const r = evaluateGeofence({ ...base, ...north(500), accuracyMeters: 10 });
    expect(r.allowed).toBe(false);
    expect(r.withinFence).toBe(false);
    expect(r.flags).toContain("OUTSIDE_FENCE");
    expect(r.rejectionMessage).toMatch(/HQ/);
    expect(r.rejectionMessage).toMatch(/4\d\d m outside/);
  });

  it("gives boundary benefit of the doubt up to the reported accuracy, capped at 25 m", () => {
    // 120 m away, radius 100 m, accuracy 20 m -> 100 m effective -> inside.
    expect(evaluateGeofence({ ...base, ...north(120), accuracyMeters: 20 }).allowed).toBe(true);
    // 150 m away with a huge claimed accuracy (but <=100 so not LOW_ACCURACY): tolerance caps at 25 -> 125 m -> outside.
    expect(evaluateGeofence({ ...base, ...north(150), accuracyMeters: 90 }).allowed).toBe(false);
  });

  it("rejects mock locations under Enforce even when the spoofed point is inside the fence", () => {
    const r = evaluateGeofence({ ...base, ...north(5), accuracyMeters: 5, mockLocation: true });
    expect(r.allowed).toBe(false);
    expect(r.flags).toContain("MOCK_LOCATION");
  });

  it("rejects a fix whose accuracy is too poor to trust", () => {
    const r = evaluateGeofence({ ...base, ...north(5), accuracyMeters: 400 });
    expect(r.allowed).toBe(false);
    expect(r.flags).toContain("LOW_ACCURACY");
    expect(r.rejectionMessage).toMatch(/accuracy/i);
  });

  it("requires a location when fences exist and none was sent", () => {
    const r = evaluateGeofence({ ...base });
    expect(r.allowed).toBe(false);
    expect(r.flags).toContain("LOCATION_MISSING");
  });

  it("under Warn, accepts but flags what Enforce would have rejected", () => {
    const outside = evaluateGeofence({ ...base, mode: "Warn", ...north(500), accuracyMeters: 10 });
    expect(outside).toMatchObject({ allowed: true, withinFence: false });
    expect(outside.flags).toContain("OUTSIDE_FENCE");
    const mock = evaluateGeofence({ ...base, mode: "Warn", ...north(5), accuracyMeters: 5, mockLocation: true });
    expect(mock.allowed).toBe(true);
    expect(mock.flags).toContain("MOCK_LOCATION");
  });

  it("under Off, records nothing restrictive", () => {
    const r = evaluateGeofence({ ...base, mode: "Off", ...north(5000), mockLocation: true });
    expect(r).toMatchObject({ allowed: true, flags: [] });
  });

  it("lets exempt (field/remote) staff punch from anywhere but still records the distance", () => {
    const r = evaluateGeofence({ ...base, exempt: true, ...north(5000), accuracyMeters: 10 });
    expect(r.allowed).toBe(true);
    expect(r.flags).toEqual(["EXEMPT"]);
    expect(r.distanceMeters).toBeGreaterThan(4900);
  });

  it("allows when the tenant has no fences configured, but still flags it and still rejects mock GPS under Enforce", () => {
    const ok = evaluateGeofence({ ...base, fences: [], ...north(5), accuracyMeters: 5 });
    expect(ok).toMatchObject({ allowed: true });
    expect(ok.flags).toContain("NO_FENCE_CONFIGURED");
    const spoofed = evaluateGeofence({ ...base, fences: [], ...north(5), accuracyMeters: 5, mockLocation: true });
    expect(spoofed.allowed).toBe(false);
  });

  it("checks the nearest of several fences", () => {
    const far: FenceShape = { id: "f2", name: "Warehouse", latitude: 13.5, longitude: 77.9, radiusMeters: 100 };
    const r = evaluateGeofence({ ...base, fences: [far, OFFICE], ...north(30), accuracyMeters: 5 });
    expect(r).toMatchObject({ allowed: true, fenceId: "f1" });
  });
});
