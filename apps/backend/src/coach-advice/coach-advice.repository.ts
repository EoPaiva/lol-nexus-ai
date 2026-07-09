import { Injectable } from '@nestjs/common';
import { Prisma, CoachAdvice } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CoachAdviceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByMatchAndAccount(
    matchId: string,
    riotAccountId: string,
  ): Promise<CoachAdvice | null> {
    return this.prisma.coachAdvice.findUnique({
      where: { riotAccountId_matchId: { riotAccountId, matchId } },
    });
  }

  findRecentSummaries(
    riotAccountId: string,
    excludeMatchId: string,
    limit: number,
  ): Promise<string[]> {
    return this.prisma.coachAdvice
      .findMany({
        where: { riotAccountId, matchId: { not: excludeMatchId } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { summary: true },
      })
      .then((rows) => rows.map((r) => r.summary));
  }

  create(data: {
    riotAccountId: string;
    matchId: string;
    summary: string;
    analysis: Prisma.InputJsonValue;
  }): Promise<CoachAdvice> {
    return this.prisma.coachAdvice.create({ data });
  }
}
