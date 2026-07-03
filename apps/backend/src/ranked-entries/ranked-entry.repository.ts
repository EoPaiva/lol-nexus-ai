import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RankedEntryRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsertMany(
    riotAccountId: string,
    entries: Array<{
      queueType: string;
      tier: string;
      rank: string;
      leaguePoints: number;
      wins: number;
      losses: number;
    }>,
  ): Promise<void> {
    return this.prisma.$transaction(
      entries.map((entry) =>
        this.prisma.rankedEntry.upsert({
          where: { riotAccountId_queueType: { riotAccountId, queueType: entry.queueType } },
          create: { riotAccountId, ...entry },
          update: entry,
        }),
      ),
    ).then(() => undefined);
  }
}
