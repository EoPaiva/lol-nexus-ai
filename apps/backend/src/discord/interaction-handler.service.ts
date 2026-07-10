import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { Client, Events, Interaction, MessageFlags } from 'discord.js';
import { randomUUID } from 'node:crypto';
import { correlationStorage } from '../logger/correlation.storage';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { DISCORD_CLIENT } from './discord.constants';
import { CoachAnalysisButtonHandler } from './interactions/coach-analysis-button.handler';

@Injectable()
export class InteractionHandlerService implements OnModuleInit {
  constructor(
    @Inject(DISCORD_CLIENT) private readonly client: Client,
    private readonly registry: CommandRegistryService,
    private readonly logger: LoggerService,
    private readonly coachAnalysisButtonHandler: CoachAnalysisButtonHandler,
  ) {}

  onModuleInit(): void {
    this.client.on(Events.InteractionCreate, (interaction) => {
      void this.handle(interaction);
    });
  }

  async handle(interaction: Interaction): Promise<void> {
    if (interaction.isButton()) {
      await correlationStorage.run({ correlationId: randomUUID() }, async () => {
        try {
          await this.coachAnalysisButtonHandler.handle(interaction);
        } catch (err) {
          this.logger.error('Erro ao processar botão', 'InteractionHandler', {
            err,
            customId: interaction.customId,
          });
        }
      });
      return;
    }

    if (!interaction.isChatInputCommand()) {
      return;
    }
    await correlationStorage.run({ correlationId: randomUUID() }, async () => {
      const command = this.registry.get(interaction.commandName);
      if (command === undefined) {
        this.logger.warn(`Comando desconhecido: ${interaction.commandName}`, 'InteractionHandler');
        return;
      }
      this.logger.info(`Executando /${interaction.commandName}`, 'InteractionHandler', {
        userId: interaction.user.id,
        guildId: interaction.guildId ?? undefined,
      });
      try {
        await command.execute(interaction);
      } catch (err) {
        this.logger.error(`Erro em /${interaction.commandName}`, 'InteractionHandler', { err });
        const errorMessage = {
          content: '⚠️ Ocorreu um erro ao executar o comando.',
          flags: MessageFlags.Ephemeral,
        } as const;
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp(errorMessage).catch(() => undefined);
        } else {
          await interaction.reply(errorMessage).catch(() => undefined);
        }
      }
    });
  }
}
