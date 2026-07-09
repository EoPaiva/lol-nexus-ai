-- CreateTable
CREATE TABLE "CoachAdvice" (
    "id" TEXT NOT NULL,
    "riotAccountId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "analysis" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CoachAdvice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoachAdvice_riotAccountId_idx" ON "CoachAdvice"("riotAccountId");

-- CreateIndex
CREATE INDEX "CoachAdvice_deletedAt_idx" ON "CoachAdvice"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoachAdvice_riotAccountId_matchId_key" ON "CoachAdvice"("riotAccountId", "matchId");

-- AddForeignKey
ALTER TABLE "CoachAdvice" ADD CONSTRAINT "CoachAdvice_riotAccountId_fkey" FOREIGN KEY ("riotAccountId") REFERENCES "RiotAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAdvice" ADD CONSTRAINT "CoachAdvice_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
