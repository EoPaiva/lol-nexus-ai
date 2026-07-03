-- CreateTable
CREATE TABLE "RankedEntry" (
    "id" TEXT NOT NULL,
    "riotAccountId" TEXT NOT NULL,
    "queueType" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "rank" TEXT NOT NULL,
    "leaguePoints" INTEGER NOT NULL,
    "wins" INTEGER NOT NULL,
    "losses" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "RankedEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RankedEntry_deletedAt_idx" ON "RankedEntry"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RankedEntry_riotAccountId_queueType_key" ON "RankedEntry"("riotAccountId", "queueType");

-- AddForeignKey
ALTER TABLE "RankedEntry" ADD CONSTRAINT "RankedEntry_riotAccountId_fkey" FOREIGN KEY ("riotAccountId") REFERENCES "RiotAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
