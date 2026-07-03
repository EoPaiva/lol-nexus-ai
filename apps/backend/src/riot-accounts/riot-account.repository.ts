import { Injectable } from '@nestjs/common';
import { Region, RiotAccount } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RiotAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { userId: string; puuid: string; gameName: string; tagLine: string; region: Region }): Promise<RiotAccount> {
    return this.prisma.riotAccount.create({ data });
  }

  findActiveByPuuid(puuid: string): Promise<RiotAccount | null> {
    return this.prisma.riotAccount.findFirst({ where: { puuid, deletedAt: null } });
  }

  findActiveByUserId(userId: string): Promise<RiotAccount | null> {
    return this.prisma.riotAccount.findFirst({ where: { userId, deletedAt: null } });
  }

  async softDelete(id: string): Promise<RiotAccount> {
    const current = await this.prisma.riotAccount.findUniqueOrThrow({ where: { id } });
    return this.prisma.riotAccount.update({
      where: { id },
      data: { deletedAt: new Date(), puuid: `deleted:${id}:${current.puuid}` },
    });
  }

  findAllActive(): Promise<RiotAccount[]> {
    return this.prisma.riotAccount.findMany({ where: { deletedAt: null } });
  }

  findActiveById(id: string): Promise<RiotAccount | null> {
    return this.prisma.riotAccount.findFirst({ where: { id, deletedAt: null } });
  }
}
