import { Injectable } from '@nestjs/common';
import { MatchTimeline } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MatchTimelineRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(matchId: string, rawData: object): Promise<void> {
    await this.prisma.matchTimeline
      .upsert({
        where: { matchId },
        create: { matchId, rawData },
        update: { rawData },
      })
      .then(() => undefined);
  }

  async findByMatchId(matchId: string): Promise<MatchTimeline | null> {
    return this.prisma.matchTimeline.findUnique({ where: { matchId } });
  }
}
