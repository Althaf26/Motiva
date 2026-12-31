ALTER TABLE "users"
  ADD COLUMN "email_verified_at" TIMESTAMPTZ,
  ADD COLUMN "rider_onboarding" VARCHAR(12)
    CHECK ("rider_onboarding" IN ('welcome', 'skipped', 'completed'));

CREATE TABLE "rider_email_challenges" (
  "id" UUID PRIMARY KEY,
  "purpose" VARCHAR(12) NOT NULL CHECK ("purpose" IN ('verify', 'reset')),
  "email" VARCHAR(255) NOT NULL,
  "token_hash" CHAR(64) NOT NULL UNIQUE,
  "browser_hash" CHAR(64),
  "pending_hash" TEXT,
  "user_id" UUID,
  "credential_tag" CHAR(64),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "consumed_at" TIMESTAMPTZ,
  "outcome" VARCHAR(12)
);
CREATE INDEX ON "rider_email_challenges" ("purpose", "email");
CREATE INDEX ON "rider_email_challenges" ("browser_hash", "purpose");
CREATE INDEX ON "rider_email_challenges" ("expires_at");

CREATE TABLE "rider_auth_mail" (
  "id" UUID PRIMARY KEY REFERENCES "rider_email_challenges" ("id") ON DELETE CASCADE,
  "envelope" TEXT NOT NULL,
  "sender" VARCHAR(255) NOT NULL,
  "origin" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_at" TIMESTAMPTZ NOT NULL,
  "deadline" TIMESTAMPTZ NOT NULL
);
CREATE INDEX ON "rider_auth_mail" ("next_at");
CREATE INDEX ON "rider_auth_mail" ("deadline");
