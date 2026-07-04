import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { RiotSyncService } from '../src/riot-sync/riot-sync.service';
import { PrismaService } from '../src/prisma/prisma.service';

async function main(): Promise<void> {
  const [riotAccountId] = process.argv.slice(2);
  if (riotAccountId === undefined) {
    process.stderr.write('Uso: pnpm verify:sync <riotAccountId>\n');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const riotSync = app.get(RiotSyncService);
  const prisma = app.get(PrismaService);

  try {
    const beforeMatchCount = await prisma.match.count();
    const beforeRankedCount = await prisma.rankedEntry.count({
      where: { riotAccountId },
    });

    logger.info('Contadores antes da sincronização', 'VerifyRiotSync', {
      matchesTotal: beforeMatchCount,
      rankedEntriesForAccount: beforeRankedCount,
    });

    await riotSync.syncAccount(riotAccountId);

    const afterMatchCount = await prisma.match.count();

    const newMatchesCount = afterMatchCount - beforeMatchCount;

    const rankedEntries = await prisma.rankedEntry.findMany({
      where: { riotAccountId },
    });

    logger.info('Sincronização concluída', 'VerifyRiotSync', {
      newMatches: newMatchesCount,
      totalMatches: afterMatchCount,
      rankedEntriesForAccount: rankedEntries.map((entry) => ({
        queueType: entry.queueType,
        tier: entry.tier,
        rank: entry.rank,
        leaguePoints: entry.leaguePoints,
        wins: entry.wins,
        losses: entry.losses,
      })),
    });
  } finally {
    await app.close();
  }
}

void main();
