import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AppConfigModule } from './config/app-config.module';
import { DashboardApiModule } from './dashboard-api/dashboard-api.module';
import { DiscordModule } from './discord/discord.module';
import { HealthModule } from './health/health.module';
import { CorrelationIdMiddleware } from './logger/correlation-id.middleware';
import { LoggerModule } from './logger/logger.module';
import { MatchImportModule } from './match-import/match-import.module';
import { PrismaModule } from './prisma/prisma.module';
import { QueueModule } from './queue/queue.module';
import { RedisModule } from './redis/redis.module';
import { RiotModule } from './riot/riot.module';
import { RiotSyncModule } from './riot-sync/riot-sync.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [AppConfigModule, LoggerModule, PrismaModule, UsersModule, HealthModule, DiscordModule, RedisModule, RiotModule, QueueModule, MatchImportModule, RiotSyncModule, ScheduleModule.forRoot(), SchedulerModule, DashboardApiModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*splat}');
  }
}
