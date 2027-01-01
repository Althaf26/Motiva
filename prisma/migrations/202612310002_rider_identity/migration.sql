CREATE TABLE "rider_identity_claims" (
  "id" UUID PRIMARY KEY,
  "mode" VARCHAR(16) NOT NULL,
  "browser_hash" CHAR(64) NOT NULL,
  "target_id" UUID,
  "owner_channel" VARCHAR(12),
  "owner_value" VARCHAR(255),
  "owner_tag" CHAR(64),
  "google_sub" VARCHAR(255),
  "google_email" VARCHAR(255),
  "google_verified" BOOLEAN NOT NULL DEFAULT FALSE,
  "nonce_hash" CHAR(64),
  "nonce_ends_at" TIMESTAMPTZ,
  "email_proof" VARCHAR(255),
  "otp_hash" CHAR(64),
  "otp_phone" VARCHAR(25),
  "otp_target_id" UUID,
  "otp_ends_at" TIMESTAMPTZ,
  "otp_attempts" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "completed_at" TIMESTAMPTZ
);
CREATE INDEX ON "rider_identity_claims" ("expires_at");
ALTER TABLE "rider_email_challenges" DROP CONSTRAINT "rider_email_challenges_purpose_check";
ALTER TABLE "rider_email_challenges" ADD CONSTRAINT "rider_email_challenges_purpose_check"
  CHECK ("purpose" IN ('verify', 'reset', 'claim_owner', 'claim_email'));
ALTER TABLE "rider_email_challenges" ADD COLUMN "claim_id" UUID
  REFERENCES "rider_identity_claims" ("id") ON DELETE CASCADE;
CREATE INDEX ON "rider_email_challenges" ("claim_id");
