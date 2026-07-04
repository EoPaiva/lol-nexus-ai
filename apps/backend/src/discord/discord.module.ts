import { Module } from '@nestjs/common';
import { Client, GatewayIntentBits } from 'discord.js';
import { AccountLinkingModule } from '../account-linking/account-linking.module';
import { CommandDeployerService } from './command-deployer.service';
import { CommandRegistryService } from './command-registry.service';
import { PingCommand } from './commands/ping.command';
import { PerfilCommand } from './commands/perfil.command';
import { VincularCommand } from './commands/vincular.command';
import { SLASH_COMMANDS } from './commands/slash-command.interface';
import { DiscordClientService } from './discord-client.service';
import { DISCORD_CLIENT } from './discord.constants';
import { InteractionHandlerService } from './interaction-handler.service';
import { EmbedFactory } from './ui/embed-factory';

@Module({
  imports: [AccountLinkingModule],
  providers: [
    {
      provide: DISCORD_CLIENT,
      useFactory: (): Client => new Client({ intents: [GatewayIntentBits.Guilds] }),
    },
    EmbedFactory,
    PingCommand,
    VincularCommand,
    PerfilCommand,
    {
      provide: SLASH_COMMANDS,
      useFactory: (ping: PingCommand, vincular: VincularCommand, perfil: PerfilCommand) => [ping, vincular, perfil],
      inject: [PingCommand, VincularCommand, PerfilCommand],
    },
    CommandRegistryService,
    CommandDeployerService,
    InteractionHandlerService,
    DiscordClientService,
  ],
  exports: [DiscordClientService, DISCORD_CLIENT, EmbedFactory],
})
export class DiscordModule {}
