import { Injectable } from '@nestjs/common';
import { Prisma, MatchParticipant } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MatchParticipantRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByMatchId(matchId: string): Promise<MatchParticipant[]> {
    return this.prisma.matchParticipant.findMany({ where: { matchId } });
  }

  findRecentByRiotAccountId(
    riotAccountId: string,
    excludeMatchId: string,
    limit: number,
  ): Promise<Prisma.MatchParticipantGetPayload<{ include: { match: true } }>[]> {
    return this.prisma.matchParticipant.findMany({
      where: { riotAccountId, matchId: { not: excludeMatchId } },
      include: { match: true },
      orderBy: { match: { gameCreation: 'desc' } },
      take: limit,
    });
  }
}
