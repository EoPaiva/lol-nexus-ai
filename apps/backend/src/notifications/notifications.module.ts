import { Module } from '@nestjs/common';
import { MatchParticipantsModule } from '../match-participants/match-participants.module';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { UsersModule } from '../users/users.module';
import { PostGameReportModule } from '../post-game-report/post-game-report.module';
import { DiscordModule } from '../discord/discord.module';
import { AiCoachModule } from '../ai-coach/ai-coach.module';
import { GuildConfigModule } from '../guild-config/guild-config.module';
import { NotificationService } from './notification.service';

@Module({
  imports: [
    MatchParticipantsModule,
    RiotAccountsModule,
    UsersModule,
    PostGameReportModule,
    DiscordModule,
    AiCoachModule,
    GuildConfigModule,
  ],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationsModule {}
