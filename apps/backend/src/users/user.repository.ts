import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { discordId: string; guildId?: string }): Promise<User> {
    return this.prisma.user.create({ data });
  }

  findByDiscordId(discordId: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { discordId, deletedAt: null } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  async softDelete(id: string): Promise<User> {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    return this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), discordId: `deleted:${id}:${current.discordId}` },
    });
  }

  updateGuildId(id: string, guildId: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { guildId },
    });
  }
}
