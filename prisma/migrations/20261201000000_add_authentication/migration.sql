-- Preserve existing trainers and captures. Historical trainers remain without a password.
CREATE TYPE "Role" AS ENUM ('USER', 'GYM_LEADER', 'ADMIN');

ALTER TABLE "trainers"
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "role" "Role" NOT NULL DEFAULT 'USER';

CREATE TABLE "refresh_tokens" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");
CREATE INDEX "refresh_tokens_trainerId_idx" ON "refresh_tokens"("trainerId");
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");

ALTER TABLE "refresh_tokens"
  ADD CONSTRAINT "refresh_tokens_trainerId_fkey"
  FOREIGN KEY ("trainerId") REFERENCES "trainers"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
