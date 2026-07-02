import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PingCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica a latência do bot')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gatewayPing = Math.max(0, Math.round(interaction.client.ws.ping));
    await interaction.reply(`🏓 Pong! Gateway: ${gatewayPing}ms`);
  }
}
