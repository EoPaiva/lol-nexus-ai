import { Injectable } from '@nestjs/common';
import { Match } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  exists(matchId: string): Promise<boolean> {
    return this.prisma.match
      .findUnique({ where: { id: matchId }, select: { id: true } })
      .then((row) => row !== null);
  }

  findById(matchId: string): Promise<Match | null> {
    return this.prisma.match.findUnique({ where: { id: matchId } });
  }

  upsertWithParticipants(
    match: {
      id: string;
      queueId: number;
      gameCreation: Date;
      gameDuration: number;
      gameVersion: string;
      rawData: object;
    },
    participants: Array<{
      riotAccountId: string | null;
      puuid: string;
      championId: number;
      championName: string;
      teamId: number;
      lane: string;
      win: boolean;
      kills: number;
      deaths: number;
      assists: number;
      cs: number;
      goldEarned: number;
      visionScore: number;
      totalDamageToChampions: number;
    }>,
  ): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      await tx.match.upsert({ where: { id: match.id }, create: match, update: match });
      await tx.matchParticipant.createMany({
        data: participants.map((p) => ({ ...p, matchId: match.id })),
        skipDuplicates: true,
      });
    });
  }
}
