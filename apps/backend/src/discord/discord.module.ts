import { Module } from '@nestjs/common';
import { Client, GatewayIntentBits } from 'discord.js';
import { AccountLinkingModule } from '../account-linking/account-linking.module';
import { GuildConfigModule } from '../guild-config/guild-config.module';
import { AiCoachModule } from '../ai-coach/ai-coach.module';
import { ProfileModule } from '../profile/profile.module';
import { CommandDeployerService } from './command-deployer.service';
import { CommandRegistryService } from './command-registry.service';
import { ConfigurarCanalCommand } from './commands/configurar-canal.command';
import { PingCommand } from './commands/ping.command';
import { PerfilCommand } from './commands/perfil.command';
import { VincularCommand } from './commands/vincular.command';
import { SLASH_COMMANDS } from './commands/slash-command.interface';
import { DiscordClientService } from './discord-client.service';
import { DISCORD_CLIENT } from './discord.constants';
import { InteractionHandlerService } from './interaction-handler.service';
import { CoachAnalysisButtonHandler } from './interactions/coach-analysis-button.handler';
import { EmbedFactory } from './ui/embed-factory';

@Module({
  imports: [AccountLinkingModule, GuildConfigModule, AiCoachModule, ProfileModule],
  providers: [
    {
      provide: DISCORD_CLIENT,
      useFactory: (): Client => new Client({ intents: [GatewayIntentBits.Guilds] }),
    },
    EmbedFactory,
    PingCommand,
    VincularCommand,
    PerfilCommand,
    ConfigurarCanalCommand,
    {
      provide: SLASH_COMMANDS,
      useFactory: (ping: PingCommand, vincular: VincularCommand, perfil: PerfilCommand, configurarCanal: ConfigurarCanalCommand) => [ping, vincular, perfil, configurarCanal],
      inject: [PingCommand, VincularCommand, PerfilCommand, ConfigurarCanalCommand],
    },
    CommandRegistryService,
    CommandDeployerService,
    CoachAnalysisButtonHandler,
    InteractionHandlerService,
    DiscordClientService,
  ],
  exports: [DiscordClientService, DISCORD_CLIENT, EmbedFactory],
})
export class DiscordModule {}
