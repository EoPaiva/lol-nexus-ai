import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PerfilCommand implements SlashCommand {
  constructor(
    private readonly accountLinking: AccountLinkingService,
    private readonly embeds: EmbedFactory,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Mostra sua conta Riot vinculada')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const account = await this.accountLinking.getProfile(interaction.user.id);

    const embed =
      account === null
        ? this.embeds.info('Nenhuma conta vinculada', 'Use /vincular para conectar sua conta Riot.')
        : this.embeds.info('Perfil', `${account.gameName}#${account.tagLine} (${account.region})`);

    await interaction.reply({ embeds: [embed] });
  }
}
