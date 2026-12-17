/**
 * Until an appraisal is Finalized the employee must not see the manager's rating/comments (or the
 * calibrated rating derived from it) — otherwise the "self-review first, manager second" process leaks
 * the outcome early. Pure so it can be unit tested.
 */
export function redactForSubject<T extends { status: string; managerRating?: number | null; managerComments?: string | null; calibratedRating?: number | null; managerSubmittedAt?: Date | null }>(
  appraisal: T,
): T {
  if (appraisal.status === "Finalized") return appraisal;
  return { ...appraisal, managerRating: null, managerComments: null, calibratedRating: null, managerSubmittedAt: null };
}
