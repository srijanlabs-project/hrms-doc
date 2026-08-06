/** "PAN/TAN validation & filing readiness checks" catalog gap closure — pure format checks only (no NSDL/Income Tax e-filing portal lookup exists in this environment). */
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const TAN_PATTERN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;

export function isValidPan(pan: string | null | undefined): boolean {
  return !!pan && PAN_PATTERN.test(pan);
}

export function isValidTan(tan: string | null | undefined): boolean {
  return !!tan && TAN_PATTERN.test(tan);
}
