/** What every vendor adapter normalises its raw push payload into — the core ingest path never sees vendor-specific shapes. */
export interface NormalizedBiometricEvent {
  /** The device's person id; matched to Employee.employeeCode. */
  employeeNo: string;
  eventTime: Date;
  /** Face | Fingerprint | Card | Password */
  verifyMode?: string;
  /** Present only when the terminal itself reports in/out (some are configured as dedicated check-in/out readers). */
  direction?: "In" | "Out";
  raw: unknown;
}

export interface ParsedPush {
  events: NormalizedBiometricEvent[];
  /** Device keep-alive / non-attendance traffic that was recognised and deliberately ignored. */
  ignored: number;
}

/**
 * One implementation per device vendor. Adding ZKTeco/eSSL/Suprema later is
 * "write one adapter and register it" — no schema or ingest changes
 * (see hrms-hikvision-biometric-plan).
 */
export interface BiometricVendorAdapter {
  readonly vendor: string;
  /** `body` is the parsed JSON body (or multipart text fields). Must not throw on unrecognised payloads — return `ignored`. */
  parse(body: unknown): ParsedPush;
}
