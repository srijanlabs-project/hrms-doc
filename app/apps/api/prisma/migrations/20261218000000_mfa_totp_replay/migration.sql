-- Track the last accepted TOTP time-step per factor so a one-time code cannot be replayed.
ALTER TABLE "mfa_factors" ADD COLUMN "last_used_totp_step" INTEGER;
