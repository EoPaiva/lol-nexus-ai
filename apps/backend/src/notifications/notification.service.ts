import { Inject, Injectable } from '@nestjs/common';
import { ActionRowBuilder, ButtonBuilder, Client, EmbedBuilder } from 'discord.js';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { UserRepository } from '../users/user.repository';
import { PostGameReportService } from '../post-game-report/post-game-report.service';
import { EmbedFactory } from '../discord/ui/embed-factory';
import { DISCORD_CLIENT } from '../discord/discord.constants';
import { LoggerService } from '../logger/logger.service';
import { GuildConfigRepository } from '../guild-config/guild-config.repository';
import type { User } from '@prisma/client';

interface NotificationTarget {
  send(options: { embeds: EmbedBuilder[]; components?: ActionRowBuilder<ButtonBuilder>[] }): Promise<unknown>;
}

@Injectable()
export class NotificationService {
  constructor(
    private readonly matchParticipants: MatchParticipantRepository,
    private readonly riotAccounts: RiotAccountRepository,
    private readonly users: UserRepository,
    private readonly postGameReport: PostGameReportService,
    private readonly embeds: EmbedFactory,
    @Inject(DISCORD_CLIENT) private readonly client: Client,
    private readonly logger: LoggerService,
    private readonly guildConfigs: GuildConfigRepository,
  ) {}

  async notifyNewMatch(matchId: string): Promise<void> {
    const participants = await this.matchParticipants.findByMatchId(matchId);
    const linked = participants.filter((p) => p.riotAccountId !== null);

    await Promise.allSettled(linked.map((p) => this.notifyOne(matchId, p.riotAccountId as string)));
  }

  private async resolveTarget(user: User): Promise<NotificationTarget> {
    if (user.guildId) {
      const guildConfig = await this.guildConfigs.findByGuildId(user.guildId);
      if (guildConfig?.notificationChannelId) {
        const channel = await this.client.channels.fetch(
          guildConfig.notificationChannelId,
        );
        if (channel?.isSendable()) {
          return channel;
        }
      }
    }
    return this.client.users.fetch(user.discordId);
  }

  private async notifyOne(matchId: string, riotAccountId: string): Promise<void> {
    try {
      const riotAccount = await this.riotAccounts.findActiveById(riotAccountId);
      if (!riotAccount) {
        this.logger.warn('Riot account not found or deleted', 'NotificationService', {
          riotAccountId,
          matchId,
        });
        return;
      }

      const user = await this.users.findById(riotAccount.userId);
      if (!user) {
        this.logger.warn('User not found', 'NotificationService', {
          riotAccountId,
          matchId,
        });
        return;
      }

      const target = await this.resolveTarget(user);

      const report = await this.postGameReport.buildReport(matchId, riotAccountId);
      const embed = this.embeds.postGameReport(report);
      const coachButtonRow = this.embeds.coachAnalysisButtonRow(matchId, riotAccountId);

      await target.send({ embeds: [embed], components: [coachButtonRow] });
    } catch (error) {
      this.logger.warn('Falha ao notificar participante', 'NotificationService', {
        riotAccountId,
        matchId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
