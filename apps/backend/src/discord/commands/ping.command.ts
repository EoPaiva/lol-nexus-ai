import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PingCommand implements SlashCommand {
  constructor(private readonly embeds: EmbedFactory) {}

  readonly definition = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica a latência do bot')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gatewayPing = Math.max(0, Math.round(interaction.client.ws.ping));
    const embed = this.embeds.info('🏓 Pong!', `Gateway: ${gatewayPing}ms`);
    await interaction.reply({ embeds: [embed] });
  }
}
