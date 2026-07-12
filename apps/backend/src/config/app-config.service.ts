import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvVars } from './env.validation';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<EnvVars, true>) {}

  get nodeEnv(): EnvVars['NODE_ENV'] {
    return this.config.get('NODE_ENV', { infer: true });
  }

  get port(): number {
    return this.config.get('PORT', { infer: true });
  }

  get databaseUrl(): string {
    return this.config.get('DATABASE_URL', { infer: true });
  }

  get redisUrl(): string {
    return this.config.get('REDIS_URL', { infer: true });
  }

  get dashboardOrigin(): string {
    return this.config.get('DASHBOARD_ORIGIN', { infer: true });
  }

  get riotApiKey(): string | undefined {
    const value = this.config.get('RIOT_API_KEY', { infer: true });
    return value === '' ? undefined : value;
  }

  get discordToken(): string | undefined {
    const value = this.config.get('DISCORD_TOKEN', { infer: true });
    return value === '' ? undefined : value;
  }

  get discordGuildId(): string | undefined {
    const value = this.config.get('DISCORD_GUILD_ID', { infer: true });
    return value === '' ? undefined : value;
  }

  get geminiApiKey(): string | undefined {
    const value = this.config.get('GEMINI_API_KEY', { infer: true });
    return value === '' ? undefined : value;
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
