import { Module } from '@nestjs/common';
import { Client, GatewayIntentBits } from 'discord.js';
import { CommandDeployerService } from './command-deployer.service';
import { CommandRegistryService } from './command-registry.service';
import { PingCommand } from './commands/ping.command';
import { SLASH_COMMANDS } from './commands/slash-command.interface';
import { DiscordClientService } from './discord-client.service';
import { DISCORD_CLIENT } from './discord.constants';
import { InteractionHandlerService } from './interaction-handler.service';
import { EmbedFactory } from './ui/embed-factory';

@Module({
  providers: [
    {
      provide: DISCORD_CLIENT,
      useFactory: (): Client => new Client({ intents: [GatewayIntentBits.Guilds] }),
    },
    EmbedFactory,
    PingCommand,
    {
      provide: SLASH_COMMANDS,
      useFactory: (ping: PingCommand) => [ping],
      inject: [PingCommand],
    },
    CommandRegistryService,
    CommandDeployerService,
    InteractionHandlerService,
    DiscordClientService,
  ],
  exports: [DiscordClientService, DISCORD_CLIENT],
})
export class DiscordModule {}
