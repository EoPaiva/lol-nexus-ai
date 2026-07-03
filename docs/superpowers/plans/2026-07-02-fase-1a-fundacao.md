# Fase 1A — Fundação: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar a fundação do LoL Nexus AI — monorepo NestJS com configuração validada, logs estruturados, banco PostgreSQL via Prisma com Repository Pattern, infraestrutura Docker e health check — pronta para receber o bot Discord (plano 1B) e o Riot Gateway (plano 1C).

**Architecture:** Monorepo pnpm com `apps/backend` (NestJS 11). Configuração centralizada em `AppConfigService` (ninguém toca `process.env`), logs estruturados via pino com correlation ID por requisição (`AsyncLocalStorage`), acesso a dados exclusivamente por repositórios sobre `PrismaService`. Postgres e Redis rodam em Docker Compose com health checks.

**Tech Stack:** Node ≥ 22, pnpm, NestJS 11 (Express), TypeScript 5 estrito, Prisma 6 + PostgreSQL 16, Redis 7 (ioredis), pino, Joi, Jest + ts-jest + supertest, GitHub Actions.

## Global Constraints

- Nunca usar `any` (`@typescript-eslint/no-explicit-any: error`).
- Nunca usar `console.log` (`no-console: error`) — sempre `LoggerService`.
- Nunca ler `process.env` fora de `src/config/`.
- Nunca acessar Prisma fora de repositórios (`src/**/**.repository.ts`).
- Toda entidade: `createdAt`, `updatedAt`, soft delete via `deletedAt`, FKs explícitas, índices.
- Testes unitários co-locados em `src/**/*.spec.ts`; integração/e2e em `test/**/*.{int-spec,e2e-spec}.ts`.
- Raiz do repositório: `C:\Users\mpaii\Documents\Claude\Nexus IA` (a pasta `docs/` existente permanece intocada).
- Comandos abaixo assumem terminal na raiz do repositório, com Docker Desktop, Node ≥ 22 e pnpm instalados (`corepack enable` se necessário).

---

### Task 1: Monorepo + aplicação NestJS mínima

**Files:**
- Create: `.gitignore`, `package.json`, `pnpm-workspace.yaml`
- Create: `apps/backend/package.json`, `apps/backend/tsconfig.json`, `apps/backend/nest-cli.json`, `apps/backend/.prettierrc`, `apps/backend/eslint.config.mjs`
- Create: `apps/backend/src/main.ts`, `apps/backend/src/app.module.ts`
- Test: `apps/backend/src/app.module.spec.ts`

**Interfaces:**
- Consumes: —
- Produces: `AppModule` (classe raiz que as tasks seguintes modificam); scripts pnpm `test`, `test:e2e`, `lint`, `build` no pacote `@lol-nexus/backend`.

- [ ] **Step 1: Inicializar repositório e workspace**

Criar `.gitignore`:

```gitignore
node_modules/
dist/
coverage/
.env
*.log
```

Criar `package.json` (raiz):

```json
{
  "name": "lol-nexus-ai",
  "version": "0.1.0",
  "private": true,
  "engines": { "node": ">=22" },
  "packageManager": "pnpm@9.15.0"
}
```

Criar `pnpm-workspace.yaml`:

```yaml
packages:
  - apps/*
  - packages/*
```

Rodar:

```bash
git init
git add .gitignore package.json pnpm-workspace.yaml
git commit -m "chore: inicializa monorepo pnpm"
```

- [ ] **Step 2: Configurar o pacote backend**

Criar `apps/backend/package.json`:

```json
{
  "name": "@lol-nexus/backend",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "start:dev": "nest start --watch",
    "lint": "eslint .",
    "test": "jest",
    "test:e2e": "jest --config ./test/jest-e2e.json",
    "postinstall": "prisma generate || exit 0"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.0",
    "@nestjs/config": "^4.0.0",
    "@nestjs/core": "^11.0.0",
    "@nestjs/platform-express": "^11.0.0",
    "@nestjs/terminus": "^11.0.0",
    "@prisma/client": "^6.0.0",
    "ioredis": "^5.4.0",
    "joi": "^17.13.0",
    "pino": "^9.0.0",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@eslint/js": "^9.0.0",
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@nestjs/testing": "^11.0.0",
    "@types/express": "^5.0.0",
    "@types/jest": "^29.5.0",
    "@types/node": "^22.0.0",
    "@types/supertest": "^6.0.0",
    "dotenv": "^16.4.0",
    "eslint": "^9.0.0",
    "jest": "^29.7.0",
    "prettier": "^3.3.0",
    "prisma": "^6.0.0",
    "supertest": "^7.0.0",
    "ts-jest": "^29.2.0",
    "ts-node": "^10.9.0",
    "typescript": "^5.6.0",
    "typescript-eslint": "^8.0.0"
  },
  "jest": {
    "moduleFileExtensions": ["js", "json", "ts"],
    "rootDir": "src",
    "testRegex": ".*\\.spec\\.ts$",
    "transform": { "^.+\\.ts$": "ts-jest" },
    "testEnvironment": "node",
    "setupFiles": ["dotenv/config"]
  }
}
```

Nota: o `postinstall` do Prisma só terá efeito a partir da Task 5; o `|| exit 0` evita falha enquanto o schema não existe.

Criar `apps/backend/tsconfig.json`:

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2022",
    "lib": ["ES2022"],
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*", "test/**/*"]
}
```

Criar `apps/backend/nest-cli.json`:

```json
{
  "collection": "@nestjs/schematics",
  "sourceRoot": "src"
}
```

Criar `apps/backend/.prettierrc`:

```json
{
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100
}
```

Criar `apps/backend/eslint.config.mjs`:

```js
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'eslint.config.mjs'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': 'error',
    },
  },
  {
    // Testes lidam com payloads não tipados (res.body do supertest, JSON.parse).
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
    },
  },
);
```

- [ ] **Step 3: Instalar dependências**

Rodar:

```bash
pnpm install
```

Esperado: instalação sem erros (aviso do postinstall do prisma é aceitável nesta task).

- [ ] **Step 4: Escrever o teste de fumaça (deve falhar)**

Criar `apps/backend/src/app.module.spec.ts`:

```ts
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';

describe('AppModule', () => {
  it('compila sem erros', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    expect(moduleRef).toBeDefined();
    await moduleRef.close();
  });
});
```

- [ ] **Step 5: Rodar o teste e confirmar a falha**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: FAIL — `Cannot find module './app.module'`.

- [ ] **Step 6: Implementar AppModule e bootstrap**

Criar `apps/backend/src/app.module.ts`:

```ts
import { Module } from '@nestjs/common';

@Module({
  imports: [],
})
export class AppModule {}
```

Criar `apps/backend/src/main.ts`:

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  // Porta fixa temporária — substituída pelo AppConfigService na Task 3.
  await app.listen(3000);
}

void bootstrap();
```

- [ ] **Step 7: Rodar teste e lint**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS (1 teste).

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 8: Commit**

```bash
git add apps/backend pnpm-lock.yaml
git commit -m "feat: scaffold do backend NestJS com TypeScript estrito"
```

---

### Task 2: Infraestrutura Docker (PostgreSQL + Redis)

**Files:**
- Create: `docker-compose.yml`
- Create: `apps/backend/.env.example`

**Interfaces:**
- Consumes: —
- Produces: Postgres em `localhost:5432` (user/senha/db: `nexus`) e Redis em `localhost:6379`, ambos com health check; `.env.example` com todas as variáveis que a Task 3 valida.

- [ ] **Step 1: Criar o docker-compose**

Criar `docker-compose.yml` (raiz):

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: nexus
      POSTGRES_PASSWORD: nexus
      POSTGRES_DB: nexus
    ports:
      - '5432:5432'
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U nexus -d nexus']
      interval: 5s
      timeout: 3s
      retries: 10

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    volumes:
      - redisdata:/data
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  pgdata:
  redisdata:
```

- [ ] **Step 2: Criar o .env.example**

Criar `apps/backend/.env.example`:

```env
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://nexus:nexus@localhost:5432/nexus
REDIS_URL=redis://localhost:6379
# Preenchidos nos planos 1B/1C:
RIOT_API_KEY=
DISCORD_TOKEN=
```

- [ ] **Step 3: Subir e verificar saúde**

Rodar:

```bash
docker compose up -d
docker compose ps
```

Esperado: `postgres` e `redis` com status `Up (healthy)` (aguardar ~10s se `health: starting`).

- [ ] **Step 4: Commit**

```bash
git add docker-compose.yml apps/backend/.env.example
git commit -m "feat: infraestrutura docker com postgres e redis"
```

---

### Task 3: ConfigService validado

**Files:**
- Create: `apps/backend/src/config/env.validation.ts`
- Create: `apps/backend/src/config/app-config.service.ts`
- Create: `apps/backend/src/config/app-config.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Modify: `apps/backend/src/main.ts`
- Test: `apps/backend/src/config/env.validation.spec.ts`, `apps/backend/src/config/app-config.service.spec.ts`

**Interfaces:**
- Consumes: variáveis definidas em `.env.example` (Task 2).
- Produces: `AppConfigService` global com getters tipados — `nodeEnv: 'development' | 'production' | 'test'`, `port: number`, `databaseUrl: string`, `redisUrl: string`, `riotApiKey: string | undefined`, `discordToken: string | undefined`, `isProduction: boolean`. Todas as tasks e planos futuros leem configuração exclusivamente daqui.

- [ ] **Step 1: Criar o .env local**

Rodar (PowerShell):

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
```

(`.env` está no `.gitignore`; testes e app leem daqui em desenvolvimento.)

- [ ] **Step 2: Escrever os testes (devem falhar)**

Criar `apps/backend/src/config/env.validation.spec.ts`:

```ts
import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  const validEnv = {
    DATABASE_URL: 'postgresql://nexus:nexus@localhost:5432/nexus',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('rejeita ambiente sem DATABASE_URL', () => {
    const { error } = envValidationSchema.validate({ REDIS_URL: validEnv.REDIS_URL });
    expect(error?.message).toContain('DATABASE_URL');
  });

  it('rejeita DATABASE_URL que não seja postgresql', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      DATABASE_URL: 'mysql://localhost:3306/nexus',
    });
    expect(error?.message).toContain('DATABASE_URL');
  });

  it('rejeita NODE_ENV inválido', () => {
    const { error } = envValidationSchema.validate({ ...validEnv, NODE_ENV: 'staging' });
    expect(error?.message).toContain('NODE_ENV');
  });

  it('aplica defaults de NODE_ENV e PORT', () => {
    const { value, error } = envValidationSchema.validate(validEnv);
    expect(error).toBeUndefined();
    expect(value.NODE_ENV).toBe('development');
    expect(value.PORT).toBe(3000);
  });
});
```

Criar `apps/backend/src/config/app-config.service.spec.ts`:

```ts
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
});
```

- [ ] **Step 3: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: FAIL — `Cannot find module './env.validation'`.

- [ ] **Step 4: Implementar validação e serviço**

Criar `apps/backend/src/config/env.validation.ts`:

```ts
import Joi from 'joi';

export interface EnvVars {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  RIOT_API_KEY?: string;
  DISCORD_TOKEN?: string;
}

export const envValidationSchema = Joi.object<EnvVars, true>({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql'] })
    .required(),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .required(),
  // Opcionais na Fase 1A; tornam-se obrigatórios nos planos 1B/1C.
  RIOT_API_KEY: Joi.string().allow('').optional(),
  DISCORD_TOKEN: Joi.string().allow('').optional(),
});
```

Criar `apps/backend/src/config/app-config.service.ts`:

```ts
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

  get riotApiKey(): string | undefined {
    const value = this.config.get('RIOT_API_KEY', { infer: true });
    return value === '' ? undefined : value;
  }

  get discordToken(): string | undefined {
    const value = this.config.get('DISCORD_TOKEN', { infer: true });
    return value === '' ? undefined : value;
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
```

Criar `apps/backend/src/config/app-config.module.ts`:

```ts
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfigService } from './app-config.service';
import { envValidationSchema } from './env.validation';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      validationSchema: envValidationSchema,
      validationOptions: { allowUnknown: true, abortEarly: false },
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
```

Modificar `apps/backend/src/app.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';

@Module({
  imports: [AppConfigModule],
})
export class AppModule {}
```

Modificar `apps/backend/src/main.ts`:

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(AppConfigService);
  await app.listen(config.port);
}

void bootstrap();
```

- [ ] **Step 5: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS (6 testes — o smoke test da Task 1 agora exige `.env` presente, criado no Step 1).

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src
git commit -m "feat: ConfigService tipado com validacao Joi do ambiente"
```

---

### Task 4: LoggerService estruturado com Correlation ID

**Files:**
- Create: `apps/backend/src/logger/correlation.storage.ts`
- Create: `apps/backend/src/logger/correlation-id.middleware.ts`
- Create: `apps/backend/src/logger/logger.service.ts`
- Create: `apps/backend/src/logger/logger.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Modify: `apps/backend/src/main.ts`
- Test: `apps/backend/src/logger/logger.service.spec.ts`

**Interfaces:**
- Consumes: `AppConfigService.isProduction` (Task 3).
- Produces: `LoggerService` global com métodos `debug|info|warn|error|fatal(message: string, context?: string, meta?: Record<string, unknown>): void`; token `PINO_LOGGER: symbol`; `correlationStorage: AsyncLocalStorage<{ correlationId: string }>`. Todos os módulos futuros logam por aqui.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/logger/logger.service.spec.ts`:

```ts
import pino from 'pino';
import { LoggerService } from './logger.service';
import { correlationStorage } from './correlation.storage';

interface LogLine {
  level: number;
  msg: string;
  context?: string;
  correlationId?: string;
  extra?: string;
}

describe('LoggerService', () => {
  let lines: string[];
  let logger: LoggerService;

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
  });

  const lastLine = (): LogLine => JSON.parse(lines[lines.length - 1]) as LogLine;

  it('emite JSON estruturado com contexto e metadados', () => {
    logger.info('partida importada', 'MatchImporter', { extra: 'BR1_123' });
    const entry = lastLine();
    expect(entry.msg).toBe('partida importada');
    expect(entry.context).toBe('MatchImporter');
    expect(entry.extra).toBe('BR1_123');
  });

  it('inclui o correlationId ativo', () => {
    correlationStorage.run({ correlationId: 'abc-123' }, () => {
      logger.warn('cache frio');
    });
    expect(lastLine().correlationId).toBe('abc-123');
  });

  it('suporta todos os níveis', () => {
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    logger.fatal('f');
    expect(lines).toHaveLength(5);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- logger`
Esperado: FAIL — `Cannot find module './logger.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/logger/correlation.storage.ts`:

```ts
import { AsyncLocalStorage } from 'node:async_hooks';

export interface CorrelationContext {
  correlationId: string;
}

export const correlationStorage = new AsyncLocalStorage<CorrelationContext>();
```

Criar `apps/backend/src/logger/logger.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { Logger as PinoLogger } from 'pino';
import { correlationStorage } from './correlation.storage';

export const PINO_LOGGER = Symbol('PINO_LOGGER');

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

@Injectable()
export class LoggerService {
  constructor(@Inject(PINO_LOGGER) private readonly pino: PinoLogger) {}

  debug(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, context, meta);
  }

  info(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('info', message, context, meta);
  }

  warn(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, context, meta);
  }

  error(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('error', message, context, meta);
  }

  fatal(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('fatal', message, context, meta);
  }

  private write(
    level: LogLevel,
    message: string,
    context?: string,
    meta?: Record<string, unknown>,
  ): void {
    const correlationId = correlationStorage.getStore()?.correlationId;
    this.pino[level]({ context, correlationId, ...meta }, message);
  }
}
```

Criar `apps/backend/src/logger/correlation-id.middleware.ts`:

```ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { correlationStorage } from './correlation.storage';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const correlationId = req.header('x-correlation-id') ?? randomUUID();
    res.setHeader('x-correlation-id', correlationId);
    correlationStorage.run({ correlationId }, () => next());
  }
}
```

Criar `apps/backend/src/logger/logger.module.ts`:

```ts
import { Global, Module } from '@nestjs/common';
import pino from 'pino';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService, PINO_LOGGER } from './logger.service';

@Global()
@Module({
  providers: [
    {
      provide: PINO_LOGGER,
      useFactory: (config: AppConfigService) =>
        pino({ level: config.isProduction ? 'info' : 'debug' }),
      inject: [AppConfigService],
    },
    LoggerService,
  ],
  exports: [LoggerService],
})
export class LoggerModule {}
```

Modificar `apps/backend/src/app.module.ts`:

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CorrelationIdMiddleware } from './logger/correlation-id.middleware';
import { LoggerModule } from './logger/logger.module';

@Module({
  imports: [AppConfigModule, LoggerModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*splat}');
  }
}
```

Modificar `apps/backend/src/main.ts`:

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';
import { LoggerService } from './logger/logger.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(AppConfigService);
  const logger = app.get(LoggerService);
  await app.listen(config.port);
  logger.info(`Aplicação iniciada na porta ${config.port}`, 'Bootstrap');
}

void bootstrap();
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS (9 testes).

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src
git commit -m "feat: LoggerService pino com correlation id por requisicao"
```

---

### Task 5: Prisma — schema núcleo, migration e PrismaService

**Files:**
- Create: `apps/backend/prisma/schema.prisma`
- Create: `apps/backend/src/prisma/prisma.service.ts`
- Create: `apps/backend/src/prisma/prisma.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Test: `apps/backend/test/jest-e2e.json`, `apps/backend/test/prisma/schema.int-spec.ts`

**Interfaces:**
- Consumes: Postgres da Task 2 (`DATABASE_URL` validada na Task 3).
- Produces: `PrismaService` (estende `PrismaClient`, conecta em `onModuleInit`); modelos `User`, `RiotAccount`, `Match`, `MatchParticipant` e enum `Region`; config de testes de integração/e2e (`test/jest-e2e.json`, regex `\.(int-spec|e2e-spec)\.ts$`). Repositórios (Task 6 em diante) dependem de `PrismaService`.

- [ ] **Step 1: Criar o schema**

Criar `apps/backend/prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Region {
  BR1
  NA1
  EUW1
  EUN1
  KR
  JP1
  LA1
  LA2
  OC1
  TR1
  RU
}

model User {
  id           String        @id @default(uuid())
  discordId    String        @unique
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt
  deletedAt    DateTime?
  riotAccounts RiotAccount[]

  @@index([deletedAt])
}

model RiotAccount {
  id           String             @id @default(uuid())
  userId       String
  user         User               @relation(fields: [userId], references: [id])
  puuid        String             @unique
  gameName     String
  tagLine      String
  region       Region
  createdAt    DateTime           @default(now())
  updatedAt    DateTime           @updatedAt
  deletedAt    DateTime?
  participants MatchParticipant[]

  @@index([userId])
  @@index([deletedAt])
}

model Match {
  id           String             @id // id da Riot, ex.: "BR1_1234567890"
  queueId      Int
  gameCreation DateTime
  gameDuration Int // segundos
  gameVersion  String
  rawData      Json
  createdAt    DateTime           @default(now())
  updatedAt    DateTime           @updatedAt
  deletedAt    DateTime?
  participants MatchParticipant[]

  @@index([gameCreation])
  @@index([queueId])
}

model MatchParticipant {
  id                     String       @id @default(uuid())
  matchId                String
  match                  Match        @relation(fields: [matchId], references: [id])
  riotAccountId          String?
  riotAccount            RiotAccount? @relation(fields: [riotAccountId], references: [id])
  puuid                  String
  championId             Int
  championName           String
  teamId                 Int
  lane                   String
  win                    Boolean
  kills                  Int
  deaths                 Int
  assists                Int
  cs                     Int
  goldEarned             Int
  visionScore            Int
  totalDamageToChampions Int
  createdAt              DateTime     @default(now())
  updatedAt              DateTime     @updatedAt
  deletedAt              DateTime?

  @@unique([matchId, puuid])
  @@index([puuid])
  @@index([riotAccountId])
}
```

- [ ] **Step 2: Gerar client e rodar a migration**

Rodar (docker da Task 2 precisa estar de pé):

```bash
pnpm --filter @lol-nexus/backend exec prisma migrate dev --name init --schema prisma/schema.prisma
```

Esperado: migration `init` aplicada; client gerado sem erros.

- [ ] **Step 3: Criar config de testes de integração e o teste (deve falhar)**

Criar `apps/backend/test/jest-e2e.json`:

```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": "\\.(int-spec|e2e-spec)\\.ts$",
  "transform": { "^.+\\.ts$": "ts-jest" },
  "setupFiles": ["dotenv/config"]
}
```

Criar `apps/backend/test/prisma/schema.int-spec.ts`:

```ts
import { PrismaService } from '../../src/prisma/prisma.service';

describe('Schema Prisma (integração)', () => {
  let prisma: PrismaService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
  });

  afterEach(async () => {
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria usuário com conta Riot vinculada', async () => {
    const user = await prisma.user.create({
      data: {
        discordId: '111222333',
        riotAccounts: {
          create: {
            puuid: 'puuid-teste-1',
            gameName: 'Faker',
            tagLine: 'BR1',
            region: 'BR1',
          },
        },
      },
      include: { riotAccounts: true },
    });

    expect(user.riotAccounts).toHaveLength(1);
    expect(user.riotAccounts[0].puuid).toBe('puuid-teste-1');
  });

  it('impede discordId duplicado', async () => {
    await prisma.user.create({ data: { discordId: 'dup-1' } });
    await expect(prisma.user.create({ data: { discordId: 'dup-1' } })).rejects.toThrow();
  });

  it('impede participante duplicado na mesma partida', async () => {
    await prisma.match.create({
      data: {
        id: 'BR1_1',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '16.13.1',
        rawData: {},
      },
    });
    const participant = {
      matchId: 'BR1_1',
      puuid: 'p1',
      championId: 157,
      championName: 'Yasuo',
      teamId: 100,
      lane: 'MIDDLE',
      win: true,
      kills: 10,
      deaths: 2,
      assists: 8,
      cs: 220,
      goldEarned: 14000,
      visionScore: 21,
      totalDamageToChampions: 25000,
    };
    await prisma.matchParticipant.create({ data: participant });
    await expect(prisma.matchParticipant.create({ data: participant })).rejects.toThrow();
  });
});
```

- [ ] **Step 4: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e`
Esperado: FAIL — `Cannot find module '../../src/prisma/prisma.service'`.

- [ ] **Step 5: Implementar PrismaService e módulo**

Criar `apps/backend/src/prisma/prisma.service.ts`:

```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

Criar `apps/backend/src/prisma/prisma.module.ts`:

```ts
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

Modificar `apps/backend/src/app.module.ts`:

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CorrelationIdMiddleware } from './logger/correlation-id.middleware';
import { LoggerModule } from './logger/logger.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [AppConfigModule, LoggerModule, PrismaModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*splat}');
  }
}
```

- [ ] **Step 6: Rodar testes**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e`
Esperado: PASS (3 testes de integração).

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS (testes unitários seguem verdes).

- [ ] **Step 7: Commit**

```bash
git add apps/backend/prisma apps/backend/src apps/backend/test
git commit -m "feat: schema Prisma nucleo (User, RiotAccount, Match) e PrismaService"
```

---

### Task 6: Repository Pattern — UserRepository

**Files:**
- Create: `apps/backend/src/users/user.repository.ts`
- Create: `apps/backend/src/users/users.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Test: `apps/backend/test/users/user.repository.int-spec.ts`

**Interfaces:**
- Consumes: `PrismaService` (Task 5).
- Produces: `UserRepository` com `create(data: { discordId: string }): Promise<User>`, `findByDiscordId(discordId: string): Promise<User | null>`, `findById(id: string): Promise<User | null>`, `softDelete(id: string): Promise<User>`. O plano 1D (vinculação) consome este repositório. Este é o padrão de referência: serviços nunca tocam Prisma, apenas repositórios.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/test/users/user.repository.int-spec.ts`:

```ts
import { PrismaService } from '../../src/prisma/prisma.service';
import { UserRepository } from '../../src/users/user.repository';

describe('UserRepository (integração)', () => {
  let prisma: PrismaService;
  let repository: UserRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new UserRepository(prisma);
  });

  afterEach(async () => {
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria e encontra usuário por discordId', async () => {
    const created = await repository.create({ discordId: '123456789' });
    const found = await repository.findByDiscordId('123456789');
    expect(found?.id).toBe(created.id);
  });

  it('retorna null quando não existe', async () => {
    expect(await repository.findByDiscordId('nao-existe')).toBeNull();
  });

  it('não retorna usuário soft-deletado', async () => {
    const created = await repository.create({ discordId: '999' });
    await repository.softDelete(created.id);
    expect(await repository.findByDiscordId('999')).toBeNull();
    expect(await repository.findById(created.id)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e -- user.repository`
Esperado: FAIL — `Cannot find module '../../src/users/user.repository'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/users/user.repository.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { discordId: string }): Promise<User> {
    return this.prisma.user.create({ data });
  }

  findByDiscordId(discordId: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { discordId, deletedAt: null } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  softDelete(id: string): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
```

Criar `apps/backend/src/users/users.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { UserRepository } from './user.repository';

@Module({
  providers: [UserRepository],
  exports: [UserRepository],
})
export class UsersModule {}
```

Modificar `apps/backend/src/app.module.ts` (adicionar `UsersModule` aos imports):

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { CorrelationIdMiddleware } from './logger/correlation-id.middleware';
import { LoggerModule } from './logger/logger.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [AppConfigModule, LoggerModule, PrismaModule, UsersModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*splat}');
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e`
Esperado: PASS (6 testes de integração).

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src apps/backend/test
git commit -m "feat: UserRepository com soft delete (padrao de referencia de repositorio)"
```

---

### Task 7: Health check (/health) — banco e Redis

**Files:**
- Create: `apps/backend/src/health/prisma.health.ts`
- Create: `apps/backend/src/health/redis.health.ts`
- Create: `apps/backend/src/health/health.controller.ts`
- Create: `apps/backend/src/health/health.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Test: `apps/backend/test/health/health.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService` (Task 5), `AppConfigService.redisUrl` (Task 3).
- Produces: `GET /health` → 200 `{ status: 'ok', details: { database: { status: 'up' }, redis: { status: 'up' } } }` (formato do Terminus). Usado por Docker/CI/monitoramento nos planos futuros.

- [ ] **Step 1: Escrever o teste e2e (deve falhar)**

Criar `apps/backend/test/health/health.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('GET /health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200 com banco e redis saudáveis', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.details.database.status).toBe('up');
    expect(res.body.details.redis.status).toBe('up');
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e -- health`
Esperado: FAIL — rota `/health` não existe (404) ou módulo não encontrado.

- [ ] **Step 3: Implementar indicadores e controller**

Criar `apps/backend/src/health/prisma.health.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaHealthIndicator extends HealthIndicator {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return this.getStatus(key, true);
    } catch {
      throw new HealthCheckError('Banco indisponível', this.getStatus(key, false));
    }
  }
}
```

Criar `apps/backend/src/health/redis.health.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly config: AppConfigService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const client = new Redis(this.config.redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      if (pong !== 'PONG') {
        throw new Error(`resposta inesperada: ${pong}`);
      }
      return this.getStatus(key, true);
    } catch {
      throw new HealthCheckError('Redis indisponível', this.getStatus(key, false));
    } finally {
      client.disconnect();
    }
  }
}
```

Criar `apps/backend/src/health/health.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckResult, HealthCheckService } from '@nestjs/terminus';
import { PrismaHealthIndicator } from './prisma.health';
import { RedisHealthIndicator } from './redis.health';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaIndicator: PrismaHealthIndicator,
    private readonly redisIndicator: RedisHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.prismaIndicator.isHealthy('database'),
      () => this.redisIndicator.isHealthy('redis'),
    ]);
  }
}
```

Criar `apps/backend/src/health/health.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';
import { PrismaHealthIndicator } from './prisma.health';
import { RedisHealthIndicator } from './redis.health';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [PrismaHealthIndicator, RedisHealthIndicator],
})
export class HealthModule {}
```

Modificar `apps/backend/src/app.module.ts` (adicionar `HealthModule`):

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module';
import { HealthModule } from './health/health.module';
import { CorrelationIdMiddleware } from './logger/correlation-id.middleware';
import { LoggerModule } from './logger/logger.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [AppConfigModule, LoggerModule, PrismaModule, UsersModule, HealthModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*splat}');
  }
}
```

- [ ] **Step 4: Rodar todos os testes**

Rodar: `pnpm --filter @lol-nexus/backend test:e2e`
Esperado: PASS (7 testes).

Rodar: `pnpm --filter @lol-nexus/backend test`
Esperado: PASS.

Rodar: `pnpm --filter @lol-nexus/backend lint`
Esperado: sem erros.

- [ ] **Step 5: Verificação manual**

Rodar em um terminal: `pnpm --filter @lol-nexus/backend start:dev`
Em outro (PowerShell): `Invoke-RestMethod http://localhost:3000/health | ConvertTo-Json -Depth 5`
Esperado: `status: ok`, `database: up`, `redis: up`. Encerrar o servidor após verificar.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src apps/backend/test
git commit -m "feat: health check de banco e redis via terminus"
```

---

### Task 8: CI — GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: scripts do pacote `@lol-nexus/backend` (Task 1), migrations (Task 5).
- Produces: pipeline que roda lint, testes unitários, migrations, testes de integração/e2e e build a cada push/PR. Gate de qualidade de todos os planos futuros.

- [ ] **Step 1: Criar o workflow**

Criar `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: nexus
          POSTGRES_PASSWORD: nexus
          POSTGRES_DB: nexus
        ports: ['5432:5432']
        options: >-
          --health-cmd "pg_isready -U nexus -d nexus"
          --health-interval 5s
          --health-timeout 3s
          --health-retries 10
      redis:
        image: redis:7-alpine
        ports: ['6379:6379']
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 5s
          --health-timeout 3s
          --health-retries 10
    env:
      NODE_ENV: test
      PORT: '3000'
      DATABASE_URL: postgresql://nexus:nexus@localhost:5432/nexus
      REDIS_URL: redis://localhost:6379
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @lol-nexus/backend lint
      - run: pnpm --filter @lol-nexus/backend exec prisma migrate deploy
      - run: pnpm --filter @lol-nexus/backend test
      - run: pnpm --filter @lol-nexus/backend test:e2e
      - run: pnpm --filter @lol-nexus/backend build
```

- [ ] **Step 2: Validar localmente o equivalente do pipeline**

Rodar:

```bash
pnpm --filter @lol-nexus/backend lint
pnpm --filter @lol-nexus/backend test
pnpm --filter @lol-nexus/backend test:e2e
pnpm --filter @lol-nexus/backend build
```

Esperado: todos os comandos saem com código 0.

- [ ] **Step 3: Commit**

```bash
git add .github
git commit -m "ci: pipeline com lint, testes e build"
```

---

## Critérios de aceite da Fase 1A

- `docker compose up -d` deixa Postgres e Redis saudáveis.
- `pnpm --filter @lol-nexus/backend test` e `test:e2e` verdes.
- `GET /health` responde `ok` com banco e redis `up`.
- Nenhum `any`, `console.log` ou acesso direto a `process.env`/Prisma fora dos módulos designados (garantido por ESLint + convenção de revisão).
- CI verde no primeiro push.

**Próximo plano:** `1B — Bot Discord base` (gateway discord.js, slash commands, `/ping`, EmbedFactory v1). Escrever quando esta fase estiver concluída.
