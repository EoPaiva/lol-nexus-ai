import { Injectable } from '@nestjs/common';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import type { PostGameReportDto } from '../../post-game-report/post-game-report.dto';
import type { ComparisonResult } from '../../statistics/historical-comparison.service';
import type { CoachAnalysisDto } from '../../ai-coach/coach-analysis.dto';
import { buildCoachAnalysisCustomId } from '../coach-analysis-button.util';

export enum EmbedTone {
  Brand = 0x0ac8b9,
  Success = 0x57f287,
  Error = 0xed4245,
  Warning = 0xfee75c,
  Info = 0x5865f2,
}

@Injectable()
export class EmbedFactory {
  base(tone: EmbedTone = EmbedTone.Brand): EmbedBuilder {
    return new EmbedBuilder().setColor(tone).setFooter({ text: 'LoL Nexus AI' }).setTimestamp();
  }

  success(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Success, title, description);
  }

  error(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Error, title, description);
  }

  info(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Info, title, description);
  }

  postGameReport(dto: PostGameReportDto): EmbedBuilder {
    const tone = dto.win ? EmbedTone.Success : EmbedTone.Error;
    const embed = this.base(tone)
      .setAuthor({ name: dto.summonerName, iconURL: dto.profileIconUrl })
      .setTitle(dto.win ? '🏆 Vitória' : '💀 Derrota')
      .setDescription(dto.championName);

    embed.addFields(
      {
        name: '⚔ KDA',
        value: `${dto.kills}/${dto.deaths}/${dto.assists} (${dto.kda.toFixed(2)})`,
        inline: true,
      },
      {
        name: '🌾 CS/min',
        value: dto.csPerMin.toFixed(1),
        inline: true,
      },
      {
        name: '💰 Gold/min',
        value: dto.goldPerMin.toFixed(0),
        inline: true,
      },
      {
        name: '👁 Vision',
        value: `${dto.visionScore}`,
        inline: true,
      },
      {
        name: '🎯 KP',
        value: `${(dto.killParticipation * 100).toFixed(0)}%`,
        inline: true,
      },
      {
        name: '🔥 Kill Streak Máximo',
        value: `${dto.largestKillingSpree}`,
        inline: true,
      },
    );

    if (dto.comparison === null) {
      embed.addFields({
        name: '📉 Comparação histórica',
        value: 'Primeira partida registrada — ainda sem histórico para comparar.',
      });
    } else {
      embed.addFields({
        name: '📉 Comparação histórica',
        value: this.formatComparison(dto, dto.comparison),
      });
    }

    return embed;
  }

  coachAnalysisButtonRow(matchId: string, riotAccountId: string): ActionRowBuilder<ButtonBuilder> {
    const button = new ButtonBuilder()
      .setCustomId(buildCoachAnalysisCustomId(matchId, riotAccountId))
      .setLabel('🧠 Análise do Coach IA')
      .setStyle(ButtonStyle.Primary);

    return new ActionRowBuilder<ButtonBuilder>().addComponents(button);
  }

  coachAnalysis(dto: CoachAnalysisDto): EmbedBuilder {
    const embed = this.base(EmbedTone.Info)
      .setTitle('🧠 Análise do Coach IA')
      .setDescription(dto.summary);

    const formatList = (items: string[]): string => {
      if (items.length === 0) {
        return 'Nenhum destaque desta vez.';
      }
      return items.map((item) => `• ${item}`).join('\n');
    };

    embed.addFields(
      {
        name: '❌ Erros',
        value: formatList(dto.mistakes),
      },
      {
        name: '✅ Acertos',
        value: formatList(dto.strengths),
      },
      {
        name: '➡ Próximos passos',
        value: formatList(dto.nextSteps),
      },
    );

    return embed;
  }

  private formatComparison(dto: PostGameReportDto, comparison: ComparisonResult): string {
    const trendArrow = (trend: 'up' | 'down' | 'stable'): string => {
      switch (trend) {
        case 'up':
          return '↑';
        case 'down':
          return '↓';
        case 'stable':
          return '→';
      }
    };

    const lines = [
      `KDA: ${dto.kda.toFixed(2)} ${trendArrow(comparison.kda.trend)} (média: ${comparison.kda.average.toFixed(2)})`,
      `CS/min: ${dto.csPerMin.toFixed(2)} ${trendArrow(comparison.csPerMin.trend)} (média: ${comparison.csPerMin.average.toFixed(2)})`,
      `Gold/min: ${Math.round(dto.goldPerMin)} ${trendArrow(comparison.goldPerMin.trend)} (média: ${Math.round(comparison.goldPerMin.average)})`,
      `Vision: ${dto.visionScore.toFixed(2)} ${trendArrow(comparison.visionScore.trend)} (média: ${comparison.visionScore.average.toFixed(2)})`,
    ];

    return lines.join('\n');
  }

  private titled(tone: EmbedTone, title: string, description?: string): EmbedBuilder {
    const embed = this.base(tone).setTitle(title);
    if (description !== undefined) {
      embed.setDescription(description);
    }
    return embed;
  }
}
