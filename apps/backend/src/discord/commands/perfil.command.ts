import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { ProfileService } from '../../profile/profile.service';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PerfilCommand implements SlashCommand {
  constructor(
    private readonly accountLinking: AccountLinkingService,
    private readonly profileService: ProfileService,
    private readonly embeds: EmbedFactory,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Mostra sua conta Riot vinculada e seu perfil de desempenho')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const account = await this.accountLinking.getProfile(interaction.user.id);

    if (account === null) {
      await interaction.reply({
        embeds: [this.embeds.info('Nenhuma conta vinculada', 'Use /vincular para conectar sua conta Riot.')],
      });
      return;
    }

    const profile = await this.profileService.buildProfile(account.id);
    await interaction.reply({ embeds: [this.embeds.playerProfile(account, profile)] });
  }
}
