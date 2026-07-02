import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Client, Events } from 'discord.js';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService } from '../logger/logger.service';
import { DISCORD_CLIENT } from './discord.constants';

@Injectable()
export class DiscordClientService implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(DISCORD_CLIENT) private readonly client: Client,
    private readonly config: AppConfigService,
    private readonly logger: LoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.nodeEnv === 'test') {
      return;
    }
    const token = this.config.discordToken;
    if (token === undefined) {
      this.logger.warn(
        'DISCORD_TOKEN ausente — gateway do Discord não será iniciado',
        'DiscordClientService',
      );
      return;
    }
    this.client.once(Events.ClientReady, (ready) => {
      this.logger.info(`Bot conectado como ${ready.user.tag}`, 'DiscordClientService');
    });
    await this.client.login(token);
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.destroy();
  }
}
