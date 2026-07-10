import { Injectable } from '@nestjs/common';
import { ButtonInteraction } from 'discord.js';
import { AiCoachService } from '../../ai-coach/ai-coach.service';
import { LoggerService } from '../../logger/logger.service';
import { EmbedFactory } from '../ui/embed-factory';
import { parseCoachAnalysisCustomId } from '../coach-analysis-button.util';

@Injectable()
export class CoachAnalysisButtonHandler {
  constructor(
    private readonly aiCoach: AiCoachService,
    private readonly embeds: EmbedFactory,
    private readonly logger: LoggerService,
  ) {}

  async handle(interaction: ButtonInteraction): Promise<void> {
    const parsed = parseCoachAnalysisCustomId(interaction.customId);
    if (!parsed) {
      return;
    }

    await interaction.deferReply();

    try {
      const analysis = await this.aiCoach.analyzeMatch(parsed.matchId, parsed.riotAccountId);
      const embed = this.embeds.coachAnalysis(analysis);
      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      this.logger.warn('Falha ao gerar análise de IA sob demanda', 'CoachAnalysisButtonHandler', {
        matchId: parsed.matchId,
        riotAccountId: parsed.riotAccountId,
        error: error instanceof Error ? error.message : String(error),
      });
      await interaction
        .editReply({ content: '⚠️ Não foi possível gerar a análise de IA agora. Tente novamente mais tarde.' })
        .catch(() => undefined);
    }
  }
}
