import { Injectable } from '@nestjs/common';
import { GuildConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GuildConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByGuildId(guildId: string): Promise<GuildConfig | null> {
    return this.prisma.guildConfig.findFirst({
      where: { guildId, deletedAt: null },
    });
  }

  upsertNotificationChannel(
    guildId: string,
    channelId: string,
  ): Promise<GuildConfig> {
    return this.prisma.guildConfig.upsert({
      where: { guildId },
      create: { guildId, notificationChannelId: channelId },
      update: { notificationChannelId: channelId },
    });
  }
}
