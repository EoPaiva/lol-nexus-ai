import { Inject, Injectable } from '@nestjs/common';
import { Client } from 'discord.js';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { UserRepository } from '../users/user.repository';
import { PostGameReportService } from '../post-game-report/post-game-report.service';
import { EmbedFactory } from '../discord/ui/embed-factory';
import { DISCORD_CLIENT } from '../discord/discord.constants';
import { LoggerService } from '../logger/logger.service';
import { AiCoachService } from '../ai-coach/ai-coach.service';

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
    private readonly aiCoach: AiCoachService,
  ) {}

  async notifyNewMatch(matchId: string): Promise<void> {
    const participants = await this.matchParticipants.findByMatchId(matchId);
    const linked = participants.filter((p) => p.riotAccountId !== null);

    await Promise.allSettled(linked.map((p) => this.notifyOne(matchId, p.riotAccountId as string)));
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

      const report = await this.postGameReport.buildReport(matchId, riotAccountId);
      const embed = this.embeds.postGameReport(report);

      const discordUser = await this.client.users.fetch(user.discordId);
      await discordUser.send({ embeds: [embed] });

      try {
        const analysis = await this.aiCoach.analyzeMatch(matchId, riotAccountId);
        const coachEmbed = this.embeds.coachAnalysis(analysis);
        await discordUser.send({ embeds: [coachEmbed] });
      } catch (error) {
        this.logger.warn('Falha ao gerar/enviar análise de IA', 'NotificationService', {
          riotAccountId,
          matchId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    } catch (error) {
      this.logger.warn('Falha ao notificar participante', 'NotificationService', {
        riotAccountId,
        matchId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
