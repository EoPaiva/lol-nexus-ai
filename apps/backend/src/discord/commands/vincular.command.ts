import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { RiotAccountAlreadyLinkedError } from '../../account-linking/riot-account-already-linked.error';
import { LoggerService } from '../../logger/logger.service';
import { RiotApiError } from '../../riot/riot-api.error';
import { RiotCircuitOpenError } from '../../riot/riot-circuit-breaker.service';
import { RIOT_PLATFORM_REGIONS, RiotPlatformRegion } from '../../riot/riot-region';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class VincularCommand implements SlashCommand {
  constructor(
    private readonly accountLinking: AccountLinkingService,
    private readonly embeds: EmbedFactory,
    private readonly logger: LoggerService,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('vincular')
    .setDescription('Vincula sua conta Riot ao seu Discord')
    .addStringOption((opt) => opt.setName('nome').setDescription('Nome de invocador (game name)').setRequired(true))
    .addStringOption((opt) => opt.setName('tag').setDescription('Tag (depois do #)').setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName('regiao')
        .setDescription('Região da conta')
        .setRequired(true)
        .addChoices(...RIOT_PLATFORM_REGIONS.map((region) => ({ name: region, value: region }))),
    )
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gameName = interaction.options.getString('nome', true);
    const tagLine = interaction.options.getString('tag', true);
    const region = interaction.options.getString('regiao', true) as RiotPlatformRegion;

    await interaction.deferReply();

    try {
      const account = await this.accountLinking.linkAccount(interaction.user.id, gameName, tagLine, region, interaction.guildId);
      const embed = this.embeds.success(
        'Conta vinculada!',
        `${account.gameName}#${account.tagLine} (${account.region})`,
      );
      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      this.logger.error('Falha ao vincular conta Riot', 'VincularCommand', {
        error: err instanceof Error ? err.message : String(err),
      });
      const embed = this.embeds.error('Não foi possível vincular', this.friendlyMessage(err));
      await interaction.editReply({ embeds: [embed] });
    }
  }

  private friendlyMessage(err: unknown): string {
    if (err instanceof RiotAccountAlreadyLinkedError) {
      return 'Esta conta Riot já está vinculada a outro usuário do Discord.';
    }
    if (err instanceof RiotCircuitOpenError) {
      return 'A Riot API está indisponível no momento. Tente novamente em alguns instantes.';
    }
    if (err instanceof RiotApiError && err.status === 404) {
      return 'Não encontramos essa conta Riot. Confira o nome, a tag e a região.';
    }
    return 'Algo deu errado ao vincular sua conta. Tente novamente.';
  }
}
