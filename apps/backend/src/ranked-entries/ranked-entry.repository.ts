import { Injectable } from '@nestjs/common';
import type { RankedEntry } from '@prisma/client';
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
      entries.map((entry) => {
        const fields = {
          queueType: entry.queueType,
          tier: entry.tier,
          rank: entry.rank,
          leaguePoints: entry.leaguePoints,
          wins: entry.wins,
          losses: entry.losses,
        };
        return this.prisma.rankedEntry.upsert({
          where: { riotAccountId_queueType: { riotAccountId, queueType: entry.queueType } },
          create: { riotAccountId, ...fields },
          update: fields,
        });
      }),
    ).then(() => undefined);
  }

  findByRiotAccountId(riotAccountId: string): Promise<RankedEntry[]> {
    return this.prisma.rankedEntry.findMany({
      where: { riotAccountId, deletedAt: null },
    });
  }
}
