CREATE TABLE "auth_login_challenges" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "challengeHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_login_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "auth_login_challenges_challengeHash_key"
ON "auth_login_challenges"("challengeHash");

CREATE INDEX "auth_login_challenges_userId_expiresAt_idx"
ON "auth_login_challenges"("userId", "expiresAt");

ALTER TABLE "auth_login_challenges"
ADD CONSTRAINT "auth_login_challenges_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
