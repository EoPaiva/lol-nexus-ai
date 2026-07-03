# Fase 1B — Bot Discord Base: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colocar o bot do LoL Nexus AI online no Discord — gateway conectado, slash command `/ping` funcionando com embed — e fechar os 4 achados Important da revisão final da Fase 1A (hardening de logging, config e Prisma).

**Architecture:** `DiscordModule` encapsula o client discord.js (injetado via token `DISCORD_CLIENT` para permitir fakes em teste). Comandos implementam a interface `SlashCommand` e são registrados num `CommandRegistryService`; um `CommandDeployerService` publica as definições na API do Discord no evento ready; um `InteractionHandlerService` roteia interações com correlation ID próprio por interação. `EmbedFactory` centraliza a identidade visual. O gateway NÃO conecta quando `NODE_ENV=test` ou sem token — CI e e2e permanecem herméticos.

**Tech Stack:** tudo da Fase 1A + discord.js ^14.

## Global Constraints

- Nunca usar `any`; nunca `console.log`; nunca ler `process.env` fora de `src/config/`; nunca Prisma fora de repositórios.
- Toda saída de log via `LoggerService` (após a Task 1, inclusive os logs do framework Nest).
- Testes unitários co-locados `src/**/*.spec.ts`; integração/e2e em `test/` (config `test/jest-e2e.json`).
- Nenhuma chamada real ao Discord em testes — o client é um fake injetado via `DISCORD_CLIENT`.
- Comandos exatos de verificação: `pnpm --filter @lol-nexus/backend test`, `test:e2e`, `lint`.
- Raiz do repositório: `C:\Users\mpaii\Documents\Claude\Nexus IA`, branch `main`, remote `origin` (GitHub).
- Estado herdado da Fase 1A: 12 testes unitários, 7 integração/e2e, lint/build limpos, CI verde.

---

### Task 1: Hardening de logging (achado Important #2 + minors da revisão final)

**Files:**
- Create: `apps/backend/src/logger/nest-logger.adapter.ts`
- Modify: `apps/backend/src/logger/logger.service.ts` (ordem do spread + serializer), `apps/backend/src/logger/logger.module.ts` (serializer + provider do adapter), `apps/backend/src/logger/correlation-id.middleware.ts` (cap do header), `apps/backend/src/main.ts` (useLogger)
- Test: `apps/backend/src/logger/nest-logger.adapter.spec.ts`; ampliar `logger.service.spec.ts` e `correlation-id.middleware.spec.ts`

**Interfaces:**
- Consumes: `LoggerService`, `PINO_LOGGER`, `correlationStorage` (Fase 1A Task 4).
- Produces: `NestLoggerAdapter` (implementa `LoggerService` de `@nestjs/common`; usado por `app.useLogger`). Comportamentos garantidos: `meta` não sobrescreve `context`/`correlationId`; header `x-correlation-id` inválido (>128 chars ou vazio) é descartado e substituído por UUID; `meta.err: Error` é serializado (message + stack) via `pino.stdSerializers.err`.

- [ ] **Step 1: Escrever os testes novos (devem falhar)**

Criar `apps/backend/src/logger/nest-logger.adapter.spec.ts`:

```ts
import pino from 'pino';
import { LoggerService } from './logger.service';
import { NestLoggerAdapter } from './nest-logger.adapter';

interface LogLine {
  level: number;
  msg: string;
  context?: string;
  trace?: string;
}

describe('NestLoggerAdapter', () => {
  let lines: string[];
  let adapter: NestLoggerAdapter;

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    adapter = new NestLoggerAdapter(new LoggerService(pino({ level: 'debug' }, stream)));
  });

  const lastLine = (): LogLine => JSON.parse(lines[lines.length - 1]) as LogLine;

  it('encaminha log() como info com contexto', () => {
    adapter.log('aplicação pronta', 'NestApplication');
    const entry = lastLine();
    expect(entry.msg).toBe('aplicação pronta');
    expect(entry.context).toBe('NestApplication');
    expect(entry.level).toBe(30);
  });

  it('encaminha error() com stack trace no campo trace', () => {
    adapter.error('falhou', 'Error: falhou\n  at x.ts:1', 'ExceptionsHandler');
    const entry = lastLine();
    expect(entry.level).toBe(50);
    expect(entry.trace).toContain('x.ts:1');
    expect(entry.context).toBe('ExceptionsHandler');
  });

  it('serializa mensagens não-string sem lançar', () => {
    adapter.warn({ objeto: true }, 'Ctx');
    expect(lastLine().msg).toBe('{"objeto":true}');
  });

  it('cobre debug, verbose e fatal', () => {
    adapter.debug('d');
    adapter.verbose('v');
    adapter.fatal('f');
    expect(lines).toHaveLength(3);
  });
});
```

Adicionar a `apps/backend/src/logger/logger.service.spec.ts` (novos testes no describe existente, sem alterar os atuais; atualizar o `beforeEach` existente para criar o pino com `serializers: { err: pino.stdSerializers.err }`):

```ts
  it('meta não sobrescreve context nem correlationId', () => {
    correlationStorage.run({ correlationId: 'real-id' }, () => {
      logger.info('msg', 'RealCtx', { correlationId: 'falso', context: 'falso' });
    });
    const entry = lastLine();
    expect(entry.correlationId).toBe('real-id');
    expect(entry.context).toBe('RealCtx');
  });

  it('preserva context vindo do meta quando o parâmetro é omitido', () => {
    logger.info('msg', undefined, { context: 'DoMeta' });
    expect(lastLine().context).toBe('DoMeta');
  });

  it('serializa meta.err como objeto com message e stack', () => {
    logger.error('falha', 'Ctx', { err: new Error('boom') });
    const raw = JSON.parse(lines[lines.length - 1]) as { err?: { message: string; stack?: string } };
    expect(raw.err?.message).toBe('boom');
    expect(raw.err?.stack).toBeDefined();
  });
```

Adicionar a `apps/backend/src/logger/correlation-id.middleware.spec.ts` (adaptar aos doubles já usados no arquivo):

```ts
  it('descarta header acima de 128 caracteres e gera UUID novo', () => {
    const longId = 'a'.repeat(200);
    let stored: string | undefined;
    const req = { header: () => longId } as unknown as Request;
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;
    middleware.use(req, res, () => {
      stored = correlationStorage.getStore()?.correlationId;
    });
    expect(stored).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(stored).not.toBe(longId);
  });
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- logger`
Esperado: FAIL — `Cannot find module './nest-logger.adapter'` e asserções novas falhando.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/logger/nest-logger.adapter.ts`:

```ts
import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import { LoggerService } from './logger.service';

@Injectable()
export class NestLoggerAdapter implements NestLoggerService {
  constructor(private readonly logger: LoggerService) {}

  log(message: unknown, context?: string): void {
    this.logger.info(this.stringify(message), context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.logger.error(this.stringify(message), context, trace !== undefined ? { trace } : undefined);
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn(this.stringify(message), context);
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug(this.stringify(message), context);
  }

  verbose(message: unknown, context?: string): void {
    this.logger.debug(this.stringify(message), context);
  }

  fatal(message: unknown, context?: string): void {
    this.logger.fatal(this.stringify(message), context);
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }
    if (message instanceof Error) {
      return message.stack ?? message.message;
    }
    return JSON.stringify(message);
  }
}
```

Em `logger.service.ts`, substituir o corpo de `write` para proteger os campos de rastreamento:

```ts
  private write(
    level: LogLevel,
    message: string,
    context?: string,
    meta?: Record<string, unknown>,
  ): void {
    const record: Record<string, unknown> = { ...meta };
    if (context !== undefined) {
      record.context = context;
    }
    const correlationId = correlationStorage.getStore()?.correlationId;
    if (correlationId !== undefined) {
      record.correlationId = correlationId;
    }
    this.pino[level](record, message);
  }
```

Em `logger.module.ts`, adicionar o serializer e o adapter:

```ts
import { Global, Module } from '@nestjs/common';
import pino from 'pino';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService, PINO_LOGGER } from './logger.service';
import { NestLoggerAdapter } from './nest-logger.adapter';

@Global()
@Module({
  providers: [
    {
      provide: PINO_LOGGER,
      useFactory: (config: AppConfigService) =>
        pino({
          level: config.isProduction ? 'info' : 'debug',
          serializers: { err: pino.stdSerializers.err },
        }),
      inject: [AppConfigService],
    },
    LoggerService,
    NestLoggerAdapter,
  ],
  exports: [LoggerService, NestLoggerAdapter],
})
export class LoggerModule {}
```

Em `correlation-id.middleware.ts`:

```ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { correlationStorage } from './correlation.storage';

const MAX_CORRELATION_ID_LENGTH = 128;

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header('x-correlation-id');
    const isValid =
      incoming !== undefined && incoming.length > 0 && incoming.length <= MAX_CORRELATION_ID_LENGTH;
    const correlationId = isValid ? incoming : randomUUID();
    res.setHeader('x-correlation-id', correlationId);
    correlationStorage.run({ correlationId }, () => next());
  }
}
```

Em `main.ts`:

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';
import { LoggerService } from './logger/logger.service';
import { NestLoggerAdapter } from './logger/nest-logger.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(NestLoggerAdapter));
  const config = app.get(AppConfigService);
  const logger = app.get(LoggerService);
  await app.listen(config.port);
  logger.info(`Aplicação iniciada na porta ${config.port}`, 'Bootstrap');
}

void bootstrap();
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS (12 anteriores + 8 novos = 20).

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src
git commit -m "feat: logs do framework via pino, protecao de campos de rastreamento e cap do correlation id"
```

---

### Task 2: Hardening de config e Prisma (achado Important #3 + minors)

**Files:**
- Modify: `apps/backend/src/prisma/prisma.service.ts` (datasourceUrl via config), `apps/backend/package.json` (postinstall sem `|| exit 0`)
- Modify: `apps/backend/test/prisma/schema.int-spec.ts`, `apps/backend/test/users/user.repository.int-spec.ts` (instanciar via DI do Nest)
- Modify: `apps/backend/src/config/app-config.service.spec.ts`, `apps/backend/src/config/env.validation.spec.ts` (gaps de cobertura)
- Modify: `apps/backend/test/health/health.e2e-spec.ts` (assert do header de correlação)

**Interfaces:**
- Consumes: `AppConfigService.databaseUrl`, `PrismaService`, `AppConfigModule`, `PrismaModule`.
- Produces: `PrismaService` agora recebe `AppConfigService` no construtor (`super({ datasourceUrl: config.databaseUrl })`) — **testes de integração passam a obter PrismaService via `Test.createTestingModule` + `moduleRef.init()`**, que também verifica o ciclo `onModuleInit`. Este passa a ser o padrão de teste de integração do projeto.

- [ ] **Step 1: Atualizar PrismaService**

`apps/backend/src/prisma/prisma.service.ts`:

```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: AppConfigService) {
    super({ datasourceUrl: config.databaseUrl });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

- [ ] **Step 2: Migrar os int-specs para DI**

Em `apps/backend/test/prisma/schema.int-spec.ts`, substituir o setup (afterEach e casos de teste existentes permanecem inalterados):

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('Schema Prisma (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });
```

Mesma mudança de setup em `apps/backend/test/users/user.repository.int-spec.ts` (o repositório continua `new UserRepository(prisma)`).

- [ ] **Step 3: Cobrir os gaps de spec da Fase 1A**

Adicionar a `app-config.service.spec.ts` (mesmo padrão process.env do arquivo):

```ts
  it('converte RIOT_API_KEY e DISCORD_TOKEN vazios em undefined', async () => {
    process.env.RIOT_API_KEY = '';
    process.env.DISCORD_TOKEN = '';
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
    await moduleRef.close();
  });
```

Adicionar a `env.validation.spec.ts`:

```ts
  it('rejeita REDIS_URL que não seja redis/rediss', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      REDIS_URL: 'http://localhost:6379',
    });
    expect(error?.message).toContain('REDIS_URL');
  });
```

Adicionar novo `it` a `health.e2e-spec.ts`:

```ts
  it('devolve o header x-correlation-id', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.headers['x-correlation-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
```

- [ ] **Step 4: Corrigir o postinstall**

Em `apps/backend/package.json`: `"postinstall": "prisma generate"` (remover ` || exit 0`).

- [ ] **Step 5: Rodar tudo**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (22 unitários).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8: 7 anteriores + header).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 6: Commit**

```bash
git add apps/backend
git commit -m "fix: PrismaService via AppConfigService, int-specs por DI e gaps de cobertura da revisao"
```

---

### Task 3: DiscordClientService — gateway com login condicional

**Files:**
- Modify: `apps/backend/package.json` (dep discord.js), `apps/backend/src/config/env.validation.ts` + `app-config.service.ts` (+`DISCORD_GUILD_ID` opcional), `apps/backend/.env.example`, `apps/backend/src/app.module.ts`
- Create: `apps/backend/src/discord/discord.constants.ts`, `apps/backend/src/discord/discord-client.service.ts`, `apps/backend/src/discord/discord.module.ts`
- Test: `apps/backend/src/discord/discord-client.service.spec.ts`

**Interfaces:**
- Consumes: `AppConfigService` (`discordToken`, `nodeEnv`), `LoggerService`.
- Produces: token DI `DISCORD_CLIENT: symbol` (instância `Client` do discord.js, intents `[Guilds]`); `DiscordClientService` com `onModuleInit` (loga no gateway APENAS se `nodeEnv !== 'test'` e token presente; caso contrário emite warn e retorna) e `onModuleDestroy` (destroy). `AppConfigService.discordGuildId: string | undefined`. `DiscordModule` exporta ambos.

- [ ] **Step 1: Instalar dependência**

Rodar: `pnpm --filter @lol-nexus/backend add discord.js@^14.16.0`
Esperado: instalação sem erros.

- [ ] **Step 2: Escrever o teste (deve falhar)**

Criar `apps/backend/src/discord/discord-client.service.spec.ts`:

```ts
import pino from 'pino';
import { Client } from 'discord.js';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService } from '../logger/logger.service';
import { DiscordClientService } from './discord-client.service';

interface FakeClient {
  once: jest.Mock;
  login: jest.Mock;
  destroy: jest.Mock;
}

describe('DiscordClientService', () => {
  let lines: string[];
  let logger: LoggerService;
  let fakeClient: FakeClient;

  const makeConfig = (token: string | undefined, nodeEnv: string): AppConfigService =>
    ({ discordToken: token, nodeEnv }) as unknown as AppConfigService;

  const makeService = (config: AppConfigService): DiscordClientService =>
    new DiscordClientService(fakeClient as unknown as Client, config, logger);

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
    fakeClient = {
      once: jest.fn(),
      login: jest.fn().mockResolvedValue('token'),
      destroy: jest.fn().mockResolvedValue(undefined),
    };
  });

  it('não conecta sem token e loga aviso', async () => {
    await makeService(makeConfig(undefined, 'development')).onModuleInit();
    expect(fakeClient.login).not.toHaveBeenCalled();
    expect(lines.some((l) => l.includes('DISCORD_TOKEN ausente'))).toBe(true);
  });

  it('não conecta em ambiente de teste mesmo com token', async () => {
    await makeService(makeConfig('tok', 'test')).onModuleInit();
    expect(fakeClient.login).not.toHaveBeenCalled();
  });

  it('conecta com token fora de teste e registra handler de ready', async () => {
    await makeService(makeConfig('tok', 'development')).onModuleInit();
    expect(fakeClient.login).toHaveBeenCalledWith('tok');
    expect(fakeClient.once).toHaveBeenCalled();
  });

  it('destrói o client no shutdown', async () => {
    await makeService(makeConfig('tok', 'development')).onModuleDestroy();
    expect(fakeClient.destroy).toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- discord`
Esperado: FAIL — módulos inexistentes.

- [ ] **Step 4: Implementar**

`apps/backend/src/discord/discord.constants.ts`:

```ts
export const DISCORD_CLIENT = Symbol('DISCORD_CLIENT');
```

`apps/backend/src/discord/discord-client.service.ts`:

```ts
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
```

`apps/backend/src/discord/discord.module.ts`:

```ts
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
```

Em `env.validation.ts`, adicionar ao interface `EnvVars`:

```ts
  DISCORD_GUILD_ID?: string;
```

E ao schema:

```ts
  DISCORD_GUILD_ID: Joi.string().allow('').optional(),
```

Em `app-config.service.ts`:

```ts
  get discordGuildId(): string | undefined {
    const value = this.config.get('DISCORD_GUILD_ID', { infer: true });
    return value === '' ? undefined : value;
  }
```

Em `.env.example`, adicionar após DISCORD_TOKEN:

```env
# Guild (servidor) de desenvolvimento para registro instantâneo de comandos:
DISCORD_GUILD_ID=
```

Em `app.module.ts`, adicionar `DiscordModule` aos imports (preservando todo o resto).

- [ ] **Step 5: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (26).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8 — o e2e boota AppModule com DiscordModule; NODE_ENV=test impede login real).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 6: Commit**

```bash
git add apps/backend pnpm-lock.yaml
git commit -m "feat: modulo Discord com gateway condicional e client injetavel"
```

---

### Task 4: Registro de comandos, InteractionHandler e /ping

**Files:**
- Create: `apps/backend/src/discord/commands/slash-command.interface.ts`, `apps/backend/src/discord/commands/ping.command.ts`, `apps/backend/src/discord/command-registry.service.ts`, `apps/backend/src/discord/command-deployer.service.ts`, `apps/backend/src/discord/interaction-handler.service.ts`
- Modify: `apps/backend/src/discord/discord.module.ts`
- Test: `apps/backend/src/discord/command-registry.service.spec.ts`, `apps/backend/src/discord/interaction-handler.service.spec.ts`, `apps/backend/src/discord/commands/ping.command.spec.ts`

**Interfaces:**
- Consumes: `DISCORD_CLIENT`, `LoggerService`, `correlationStorage`, `AppConfigService.discordGuildId`.
- Produces: token `SLASH_COMMANDS: symbol` (array de `SlashCommand`); interface `SlashCommand` `{ definition: RESTPostAPIChatInputApplicationCommandsJSONBody; execute(interaction: ChatInputCommandInteraction): Promise<void> }`; `CommandRegistryService.get(name)` e `.definitions`; `CommandDeployerService` (publica no ready: guild-scoped se `discordGuildId`, global caso contrário); `InteractionHandlerService.handle(interaction)` roteia com correlationId por interação e responde erro efêmero via `MessageFlags.Ephemeral`. Todo comando futuro só precisa: implementar `SlashCommand`, ser provider e entrar no array `SLASH_COMMANDS`.

- [ ] **Step 1: Escrever os testes (devem falhar)**

Criar `apps/backend/src/discord/commands/ping.command.spec.ts`:

```ts
import { ChatInputCommandInteraction } from 'discord.js';
import { PingCommand } from './ping.command';

describe('PingCommand', () => {
  it('define o comando /ping', () => {
    const command = new PingCommand();
    expect(command.definition.name).toBe('ping');
    expect(command.definition.description.length).toBeGreaterThan(0);
  });

  it('responde com a latência do gateway', async () => {
    const command = new PingCommand();
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      client: { ws: { ping: 42 } },
      reply,
    } as unknown as ChatInputCommandInteraction;
    await command.execute(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    const arg = reply.mock.calls[0][0] as string;
    expect(String(arg)).toContain('42');
  });
});
```

Criar `apps/backend/src/discord/command-registry.service.spec.ts`:

```ts
import { CommandRegistryService } from './command-registry.service';
import { PingCommand } from './commands/ping.command';

describe('CommandRegistryService', () => {
  it('indexa comandos por nome e expõe definições', () => {
    const ping = new PingCommand();
    const registry = new CommandRegistryService([ping]);
    expect(registry.get('ping')).toBe(ping);
    expect(registry.get('inexistente')).toBeUndefined();
    expect(registry.definitions).toEqual([ping.definition]);
  });
});
```

Criar `apps/backend/src/discord/interaction-handler.service.spec.ts`:

```ts
import pino from 'pino';
import { Client, Interaction } from 'discord.js';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { InteractionHandlerService } from './interaction-handler.service';
import { SlashCommand } from './commands/slash-command.interface';

describe('InteractionHandlerService', () => {
  let lines: string[];
  let logger: LoggerService;

  const makeHandler = (commands: SlashCommand[]): InteractionHandlerService =>
    new InteractionHandlerService(
      { on: jest.fn() } as unknown as Client,
      new CommandRegistryService(commands),
      logger,
    );

  const makeInteraction = (
    overrides: Record<string, unknown> = {},
  ): { reply: jest.Mock; interaction: Interaction } => {
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      isChatInputCommand: () => true,
      commandName: 'ping',
      user: { id: 'u1' },
      guildId: 'g1',
      deferred: false,
      replied: false,
      reply,
      followUp: jest.fn().mockResolvedValue(undefined),
      ...overrides,
    } as unknown as Interaction;
    return { reply, interaction };
  };

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
  });

  it('roteia a interação para o comando correto', async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute,
    };
    const { interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('atribui correlationId ao log da interação', async () => {
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute: jest.fn().mockResolvedValue(undefined),
    };
    const { interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    const entry = JSON.parse(lines[0]) as { correlationId?: string };
    expect(entry.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('loga aviso para comando desconhecido', async () => {
    const { interaction } = makeInteraction({ commandName: 'sumido' });
    await makeHandler([]).handle(interaction);
    expect(lines.some((l) => l.includes('Comando desconhecido'))).toBe(true);
  });

  it('responde erro efêmero quando o comando lança', async () => {
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute: jest.fn().mockRejectedValue(new Error('boom')),
    };
    const { reply, interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    expect(lines.some((l) => l.includes('boom'))).toBe(true);
  });

  it('ignora interações que não são chat input', async () => {
    const { reply, interaction } = makeInteraction({ isChatInputCommand: () => false });
    await makeHandler([]).handle(interaction);
    expect(reply).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- discord`
Esperado: FAIL — módulos inexistentes.

- [ ] **Step 3: Implementar**

`apps/backend/src/discord/commands/slash-command.interface.ts`:

```ts
import {
  ChatInputCommandInteraction,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';

export const SLASH_COMMANDS = Symbol('SLASH_COMMANDS');

export interface SlashCommand {
  readonly definition: RESTPostAPIChatInputApplicationCommandsJSONBody;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}
```

`apps/backend/src/discord/commands/ping.command.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PingCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica a latência do bot')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gatewayPing = Math.max(0, Math.round(interaction.client.ws.ping));
    await interaction.reply(`🏓 Pong! Gateway: ${gatewayPing}ms`);
  }
}
```

`apps/backend/src/discord/command-registry.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import { SLASH_COMMANDS, SlashCommand } from './commands/slash-command.interface';

@Injectable()
export class CommandRegistryService {
  private readonly commands = new Map<string, SlashCommand>();

  constructor(@Inject(SLASH_COMMANDS) commands: SlashCommand[]) {
    for (const command of commands) {
      this.commands.set(command.definition.name, command);
    }
  }

  get(name: string): SlashCommand | undefined {
    return this.commands.get(name);
  }

  get definitions(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
    return [...this.commands.values()].map((command) => command.definition);
  }
}
```

`apps/backend/src/discord/command-deployer.service.ts`:

```ts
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
```

`apps/backend/src/discord/interaction-handler.service.ts`:

```ts
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { Client, Events, Interaction, MessageFlags } from 'discord.js';
import { randomUUID } from 'node:crypto';
import { correlationStorage } from '../logger/correlation.storage';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { DISCORD_CLIENT } from './discord.constants';

@Injectable()
export class InteractionHandlerService implements OnModuleInit {
  constructor(
    @Inject(DISCORD_CLIENT) private readonly client: Client,
    private readonly registry: CommandRegistryService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit(): void {
    this.client.on(Events.InteractionCreate, (interaction) => {
      void this.handle(interaction);
    });
  }

  async handle(interaction: Interaction): Promise<void> {
    if (!interaction.isChatInputCommand()) {
      return;
    }
    await correlationStorage.run({ correlationId: randomUUID() }, async () => {
      const command = this.registry.get(interaction.commandName);
      if (command === undefined) {
        this.logger.warn(`Comando desconhecido: ${interaction.commandName}`, 'InteractionHandler');
        return;
      }
      this.logger.info(`Executando /${interaction.commandName}`, 'InteractionHandler', {
        userId: interaction.user.id,
        guildId: interaction.guildId ?? undefined,
      });
      try {
        await command.execute(interaction);
      } catch (err) {
        this.logger.error(`Erro em /${interaction.commandName}`, 'InteractionHandler', { err });
        const errorMessage = {
          content: '⚠️ Ocorreu um erro ao executar o comando.',
          flags: MessageFlags.Ephemeral,
        } as const;
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp(errorMessage).catch(() => undefined);
        } else {
          await interaction.reply(errorMessage).catch(() => undefined);
        }
      }
    });
  }
}
```

Atualizar `discord.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { Client, GatewayIntentBits } from 'discord.js';
import { CommandDeployerService } from './command-deployer.service';
import { CommandRegistryService } from './command-registry.service';
import { PingCommand } from './commands/ping.command';
import { SLASH_COMMANDS } from './commands/slash-command.interface';
import { DiscordClientService } from './discord-client.service';
import { DISCORD_CLIENT } from './discord.constants';
import { InteractionHandlerService } from './interaction-handler.service';

@Module({
  providers: [
    {
      provide: DISCORD_CLIENT,
      useFactory: (): Client => new Client({ intents: [GatewayIntentBits.Guilds] }),
    },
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
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (34).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src
git commit -m "feat: registro de slash commands, interaction handler com correlation id e /ping"
```

---

### Task 5: EmbedFactory v1

**Files:**
- Create: `apps/backend/src/discord/ui/embed-factory.ts`
- Modify: `apps/backend/src/discord/commands/ping.command.ts` (+construtor com EmbedFactory), `apps/backend/src/discord/discord.module.ts` (+provider `EmbedFactory`)
- Test: `apps/backend/src/discord/ui/embed-factory.spec.ts`; ajustar `ping.command.spec.ts`

**Interfaces:**
- Consumes: `EmbedBuilder` do discord.js.
- Produces: `EmbedTone` (`Brand=0x0ac8b9`, `Success=0x57f287`, `Error=0xed4245`, `Warning=0xfee75c`, `Info=0x5865f2`); `EmbedFactory.base(tone?)`, `.success(title, description?)`, `.error(title, description?)`, `.info(title, description?)` — todos retornam `EmbedBuilder` com cor do tom, footer `LoL Nexus AI` e timestamp. Toda mensagem rica do bot passa a usar a factory (regra do Design System do projeto).

- [ ] **Step 1: Escrever os testes (devem falhar)**

Criar `apps/backend/src/discord/ui/embed-factory.spec.ts`:

```ts
import { EmbedFactory, EmbedTone } from './embed-factory';

describe('EmbedFactory', () => {
  const factory = new EmbedFactory();

  it('cria embed base com cor da marca, footer e timestamp', () => {
    const json = factory.base().toJSON();
    expect(json.color).toBe(EmbedTone.Brand);
    expect(json.footer?.text).toBe('LoL Nexus AI');
    expect(json.timestamp).toBeDefined();
  });

  it('aplica o tom informado', () => {
    expect(factory.base(EmbedTone.Error).toJSON().color).toBe(EmbedTone.Error);
  });

  it('success/error/info definem título, descrição e tom', () => {
    const json = factory.success('Deu certo', 'Detalhes').toJSON();
    expect(json.title).toBe('Deu certo');
    expect(json.description).toBe('Detalhes');
    expect(json.color).toBe(EmbedTone.Success);
    expect(factory.error('Falhou').toJSON().color).toBe(EmbedTone.Error);
    expect(factory.info('Info').toJSON().color).toBe(EmbedTone.Info);
  });
});
```

Atualizar `ping.command.spec.ts` — o `/ping` passa a responder com embed:

```ts
import { ChatInputCommandInteraction } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { PingCommand } from './ping.command';

describe('PingCommand', () => {
  const makeCommand = (): PingCommand => new PingCommand(new EmbedFactory());

  it('define o comando /ping', () => {
    const command = makeCommand();
    expect(command.definition.name).toBe('ping');
    expect(command.definition.description.length).toBeGreaterThan(0);
  });

  it('responde com embed contendo a latência do gateway', async () => {
    const command = makeCommand();
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      client: { ws: { ping: 42 } },
      reply,
    } as unknown as ChatInputCommandInteraction;
    await command.execute(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    const arg = reply.mock.calls[0][0] as {
      embeds: Array<{ toJSON: () => { description?: string } }>;
    };
    expect(arg.embeds).toHaveLength(1);
    expect(arg.embeds[0].toJSON().description).toContain('42');
  });
});
```

Atualizar também `command-registry.service.spec.ts`: onde constrói `new PingCommand()`, passar `new PingCommand(new EmbedFactory())` (import de `../ui/embed-factory` — ajustar caminho relativo).

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- discord`
Esperado: FAIL — `embed-factory` inexistente e spec do ping desatualizado.

- [ ] **Step 3: Implementar**

`apps/backend/src/discord/ui/embed-factory.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { EmbedBuilder } from 'discord.js';

export enum EmbedTone {
  Brand = 0x0ac8b9,
  Success = 0x57f287,
  Error = 0xed4245,
  Warning = 0xfee75c,
  Info = 0x5865f2,
}

@Injectable()
export class EmbedFactory {
  base(tone: EmbedTone = EmbedTone.Brand): EmbedBuilder {
    return new EmbedBuilder().setColor(tone).setFooter({ text: 'LoL Nexus AI' }).setTimestamp();
  }

  success(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Success, title, description);
  }

  error(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Error, title, description);
  }

  info(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Info, title, description);
  }

  private titled(tone: EmbedTone, title: string, description?: string): EmbedBuilder {
    const embed = this.base(tone).setTitle(title);
    if (description !== undefined) {
      embed.setDescription(description);
    }
    return embed;
  }
}
```

Atualizar `ping.command.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PingCommand implements SlashCommand {
  constructor(private readonly embeds: EmbedFactory) {}

  readonly definition = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica a latência do bot')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gatewayPing = Math.max(0, Math.round(interaction.client.ws.ping));
    const embed = this.embeds.info('🏓 Pong!', `Gateway: ${gatewayPing}ms`);
    await interaction.reply({ embeds: [embed] });
  }
}
```

Em `discord.module.ts`, adicionar `EmbedFactory` aos providers (import de `./ui/embed-factory`).

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (37).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src
git commit -m "feat: EmbedFactory v1 e /ping com embed"
```

---

### Task 6: README, docs no repositório e verificação real do gateway

**Files:**
- Create: `README.md` (raiz)
- Commit: pasta `docs/` (visão de produto, prompts e planos)
- Verificação manual: boot com token real + push + CI

**Interfaces:**
- Consumes: tudo anterior.
- Produces: repositório auto-descritivo; bot verificado online; CI verde no remote.

- [ ] **Step 1: Criar README.md na raiz**

Conteúdo (bloco único):

````markdown
# LoL Nexus AI

Plataforma de inteligência para jogadores de League of Legends — análises de partidas,
coach por IA e estatísticas, com o Discord como interface principal.

## Stack

NestJS 11 · TypeScript (estrito) · Prisma 6 + PostgreSQL 16 · Redis 7 · discord.js 14 · pnpm

## Setup

```bash
pnpm install
docker compose up -d               # Postgres + Redis
cp apps/backend/.env.example apps/backend/.env   # preencha DISCORD_TOKEN etc.
pnpm --filter @lol-nexus/backend exec prisma migrate dev
pnpm --filter @lol-nexus/backend start:dev
```

## Testes

```bash
pnpm --filter @lol-nexus/backend test       # unitários
pnpm --filter @lol-nexus/backend test:e2e   # integração/e2e (requer docker)
pnpm --filter @lol-nexus/backend lint
```

## Documentação

- `docs/LoL-Nexus-AI-Documento-01-Product-Vision.md` — visão de produto
- `docs/superpowers/plans/` — roadmap e planos de implementação por fase
````

- [ ] **Step 2: Commitar README e docs**

```bash
git add README.md docs
git commit -m "docs: README de setup e documentacao do projeto no repositorio"
```

- [ ] **Step 3: Verificação real do gateway (requer DISCORD_TOKEN válido no .env)**

Rodar em background: `pnpm --filter @lol-nexus/backend start:dev`
Esperado nos logs (JSON): `"Bot conectado como <nome>#<tag>"` e depois `"Comandos registrados..."`.
Encerrar o processo após confirmar.

Caso o login falhe com `TokenInvalid`: o token no `.env` foi regenerado/revogado — pedir novo token ao usuário, atualizar `.env` e repetir. NÃO commitar o token.

- [ ] **Step 4: Push e CI**

```bash
git push origin main
```

Confirmar CI verde: `gh run watch $(gh run list --limit 1 --json databaseId --jq '.[0].databaseId') --exit-status`

- [ ] **Step 5: Handoff ao usuário**

Gerar a URL de convite (least privilege — respostas de slash command não exigem permissões adicionais):
`https://discord.com/api/oauth2/authorize?client_id=<APPLICATION_ID>&scope=bot%20applications.commands&permissions=0`
(`APPLICATION_ID` = Application ID no Discord Developer Portal.)

Usuário convida o bot a um servidor de teste, define `DISCORD_GUILD_ID` no `.env` (registro instantâneo de comandos) e executa `/ping`.

---

## Critérios de aceite da Fase 1B

- 37 testes unitários + 8 integração/e2e verdes; lint e build limpos; CI verde no remote.
- Logs do framework Nest saem em JSON estruturado via pino.
- Bot conecta ao gateway com token real e registra comandos.
- `/ping` responde com embed em servidor de teste (validação do usuário).
- Achados Important #2 e #3 da revisão da Fase 1A fechados; minors de config/testes cobertos.

**Próximo plano:** `1C — Riot Gateway` (client da Riot API com rate limiter, retry, cache e circuit breaker) — inclui o achado #4 da revisão (RedisModule compartilhado).
