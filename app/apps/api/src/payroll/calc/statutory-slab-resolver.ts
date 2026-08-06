/** "State-wise Professional Tax / LWF / Minimum Wages slabs" catalog gap closure — most-specific-state-wins with a "Default" fallback, same resolution shape as LeavePolicy/PerDiemPolicy's scope convention. */
export function resolveStatutorySlab<T extends { state: string }>(slabs: T[], employeeState: string | null | undefined): T | undefined {
  const stateMatch = employeeState ? slabs.find((s) => s.state === employeeState) : undefined;
  return stateMatch ?? slabs.find((s) => s.state === "Default");
}
