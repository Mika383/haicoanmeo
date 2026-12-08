BEGIN;

CREATE TYPE "ProfileGender" AS ENUM ('FEMALE', 'MALE', 'OTHER');

ALTER TYPE "AuthAuditAction" ADD VALUE 'PROFILE_UPDATED';
ALTER TYPE "AuthAuditAction" ADD VALUE 'USERNAME_CHANGED';

ALTER TABLE "User"
    ADD COLUMN "dateOfBirth" DATE,
    ADD COLUMN "gender" "ProfileGender",
    ADD COLUMN "profileVersion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "LoginIdentifier" (
    "value" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "isUsername" BOOLEAN NOT NULL DEFAULT false,
    "isGoogleEmail" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "LoginIdentifier_pkey" PRIMARY KEY ("value"),
    CONSTRAINT "LoginIdentifier_normalized_value" CHECK ("value" = lower(trim("value"))),
    CONSTRAINT "LoginIdentifier_has_purpose" CHECK ("isUsername" OR "isGoogleEmail"),
    CONSTRAINT "LoginIdentifier_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "LoginIdentifier_userId_idx" ON "LoginIdentifier"("userId");
CREATE UNIQUE INDEX "LoginIdentifier_username_key" ON "LoginIdentifier"("userId") WHERE "isUsername" = true;
CREATE UNIQUE INDEX "LoginIdentifier_googleEmail_key" ON "LoginIdentifier"("userId") WHERE "isGoogleEmail" = true;

INSERT INTO "LoginIdentifier" ("value", "userId", "isUsername")
SELECT lower(trim("email")), "id", true FROM "User";

ALTER TABLE "AccountSecurityChallenge"
    ADD COLUMN "targetEmail" TEXT,
    ADD COLUMN "approval" TEXT;

COMMIT;
