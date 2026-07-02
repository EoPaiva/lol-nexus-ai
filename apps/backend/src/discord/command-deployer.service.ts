import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { Client, Events } from 'discord.js';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { DISCORD_CLIENT } from './discord.constants';

@Injectable()
export class CommandDeployerService implements OnModuleInit {
  constructor(
    @Inject(DISCORD_CLIENT) private readonly client: Client,
    private readonly registry: CommandRegistryService,
    private readonly config: AppConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit(): void {
    this.client.once(Events.ClientReady, (ready) => {
      void this.deploy(ready);
    });
  }

  private async deploy(client: Client<true>): Promise<void> {
    const definitions = this.registry.definitions;
    const guildId = this.config.discordGuildId;
    try {
      if (guildId !== undefined) {
        await client.application.commands.set(definitions, guildId);
        this.logger.info(`Comandos registrados no guild ${guildId}`, 'CommandDeployer', {
          count: definitions.length,
        });
      } else {
        await client.application.commands.set(definitions);
        this.logger.info('Comandos registrados globalmente', 'CommandDeployer', {
          count: definitions.length,
        });
      }
    } catch (err) {
      this.logger.error('Falha ao registrar comandos', 'CommandDeployer', { err });
    }
  }
}
