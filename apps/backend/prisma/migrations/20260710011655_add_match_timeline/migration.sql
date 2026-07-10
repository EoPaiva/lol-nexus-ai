-- CreateTable
CREATE TABLE "MatchTimeline" (
    "matchId" TEXT NOT NULL,
    "rawData" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MatchTimeline_pkey" PRIMARY KEY ("matchId")
);

-- CreateIndex
CREATE INDEX "MatchTimeline_deletedAt_idx" ON "MatchTimeline"("deletedAt");

-- AddForeignKey
ALTER TABLE "MatchTimeline" ADD CONSTRAINT "MatchTimeline_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
