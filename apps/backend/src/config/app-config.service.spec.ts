import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { AppConfigService } from './app-config.service';
import { envValidationSchema } from './env.validation';

describe('AppConfigService', () => {
  // A validação do ConfigModule roda sobre process.env, então o teste
  // manipula process.env diretamente (com restauração no afterEach).
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      PORT: '4000',
      DATABASE_URL: 'postgresql://nexus:nexus@localhost:5432/nexus',
      REDIS_URL: 'redis://localhost:6379',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('expõe valores tipados a partir do ambiente', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ],
      providers: [AppConfigService],
    }).compile();

    const config = moduleRef.get(AppConfigService);
    expect(config.nodeEnv).toBe('test');
    expect(config.port).toBe(4000);
    expect(config.databaseUrl).toBe('postgresql://nexus:nexus@localhost:5432/nexus');
    expect(config.redisUrl).toBe('redis://localhost:6379');
    expect(config.isProduction).toBe(false);
    await moduleRef.close();
  });

  it('converte RIOT_API_KEY, DISCORD_TOKEN e GEMINI_API_KEY vazios em undefined', async () => {
    process.env.RIOT_API_KEY = '';
    process.env.DISCORD_TOKEN = '';
    process.env.GEMINI_API_KEY = '';
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ],
      providers: [AppConfigService],
    }).compile();
    const config = moduleRef.get(AppConfigService);
    expect(config.riotApiKey).toBeUndefined();
    expect(config.discordToken).toBeUndefined();
    expect(config.geminiApiKey).toBeUndefined();
    await moduleRef.close();
  });

  it('aplica valor padrão para DASHBOARD_ORIGIN quando não setada', async () => {
    // Não setar DASHBOARD_ORIGIN em process.env para testar o default
    delete process.env.DASHBOARD_ORIGIN;
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ],
      providers: [AppConfigService],
    }).compile();
    const config = moduleRef.get(AppConfigService);
    expect(config.dashboardOrigin).toBe('http://localhost:3001');
    await moduleRef.close();
  });

  it('respeita valor customizado para DASHBOARD_ORIGIN quando setada', async () => {
    const customOrigin = 'https://dashboard.example.com';
    process.env.DASHBOARD_ORIGIN = customOrigin;
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ],
      providers: [AppConfigService],
    }).compile();
    const config = moduleRef.get(AppConfigService);
    expect(config.dashboardOrigin).toBe(customOrigin);
    await moduleRef.close();
  });
});
