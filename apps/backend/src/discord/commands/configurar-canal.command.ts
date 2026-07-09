import { Injectable } from '@nestjs/common';
import { ChannelType, ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { GuildConfigRepository } from '../../guild-config/guild-config.repository';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class ConfigurarCanalCommand implements SlashCommand {
  constructor(
    private readonly guildConfigs: GuildConfigRepository,
    private readonly embeds: EmbedFactory,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('configurar-canal')
    .setDescription('Define o canal onde os relatórios pós-partida serão enviados')
    .addChannelOption((opt) =>
      opt
        .setName('canal')
        .setDescription('Canal de texto para as notificações de partida')
        .setRequired(true)
        .addChannelTypes(ChannelType.GuildText),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply();

    try {
      if (!interaction.guildId) {
        const embed = this.embeds.error(
          'Erro',
          'Este comando só pode ser usado em um servidor.',
        );
        await interaction.editReply({ embeds: [embed] });
        return;
      }

      const channel = interaction.options.getChannel('canal', true);
      await this.guildConfigs.upsertNotificationChannel(interaction.guildId, channel.id);

      const embed = this.embeds.success(
        'Canal configurado!',
        `Os relatórios pós-partida serão enviados para <#${channel.id}>.`,
      );
      await interaction.editReply({ embeds: [embed] });
    } catch {
      const embed = this.embeds.error(
        'Erro',
        'Não foi possível configurar o canal. Tente novamente.',
      );
      await interaction.editReply({ embeds: [embed] });
    }
  }
}
