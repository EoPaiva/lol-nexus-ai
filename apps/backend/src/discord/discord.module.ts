import { Module } from '@nestjs/common';
import { Client, GatewayIntentBits } from 'discord.js';
import { DiscordClientService } from './discord-client.service';
import { DISCORD_CLIENT } from './discord.constants';

@Module({
  providers: [
    {
      provide: DISCORD_CLIENT,
      useFactory: (): Client => new Client({ intents: [GatewayIntentBits.Guilds] }),
    },
    DiscordClientService,
  ],
  exports: [DiscordClientService, DISCORD_CLIENT],
})
export class DiscordModule {}
