import { Injectable, Logger } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

/**
 * "Security: field-level Encryption" catalog gap closure — AES-256-GCM for
 * sensitive PII at rest (first consumer: BankAccount.accountNumber, see
 * identity-finance.repository.ts). Distinct from identity-finance.service.ts's
 * maskTail(), which only hides a value on display — the DB column itself was
 * plaintext until this. encrypt() returns "iv.authTag.ciphertext" (each
 * base64), decrypt() reverses it; both are single self-contained strings so
 * they drop straight into an existing String column with no schema change.
 *
 * BEFORE UAT: set FIELD_ENCRYPTION_KEY (32 random bytes, base64) in the
 * environment. DEV_KEY below is a fixed, publicly-known placeholder — using
 * it in production would make every encrypted field trivially decryptable.
 *
 * decrypt() tolerates legacy plaintext: this was bolted onto an
 * already-live column (BankAccount.accountNumber), so any row written
 * before this service existed is still plaintext at rest. A payload that
 * doesn't match the 3-part "iv.authTag.ciphertext" shape is returned as-is
 * instead of throwing — the alternative is a hard 500 on every pre-existing
 * bank account, discovered via IdentityFinanceRepository.findBankAccounts
 * crashing on real seeded/dev data. New writes always encrypt via encrypt().
 */
@Injectable()
export class EncryptionService {
  private static readonly DEV_KEY = scryptSync("staffsy-dev-only-not-for-uat", "staffsy-dev-salt", 32);
  private static readonly ENCRYPTED_PAYLOAD_PATTERN = /^[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]*=*$/;

  private readonly logger = new Logger(EncryptionService.name);
  private readonly key: Buffer;

  constructor() {
    const configured = process.env.FIELD_ENCRYPTION_KEY;
    if (configured) {
      this.key = Buffer.from(configured, "base64");
      if (this.key.length !== 32) {
        throw new Error("FIELD_ENCRYPTION_KEY must be 32 random bytes, base64-encoded (openssl rand -base64 32).");
      }
    } else {
      this.logger.warn("[DEV ONLY, NOT FOR UAT] FIELD_ENCRYPTION_KEY not set — using a fixed, publicly-known development key.");
      this.key = EncryptionService.DEV_KEY;
    }
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return [iv, authTag, ciphertext].map((buf) => buf.toString("base64")).join(".");
  }

  decrypt(payload: string): string {
    if (!EncryptionService.ENCRYPTED_PAYLOAD_PATTERN.test(payload)) {
      return payload;
    }
    const [ivB64, authTagB64, ciphertextB64] = payload.split(".");
    const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(authTagB64, "base64"));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertextB64, "base64")), decipher.final()]);
    return plaintext.toString("utf-8");
  }
}
