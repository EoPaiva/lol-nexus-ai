# Fase 1C — Riot Gateway: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o único ponto de acesso à Riot API do projeto — `RiotGatewayService` — com rate limiter, retry/backoff, cache Redis, region router e circuit breaker, mais um `RedisModule` compartilhado que também fecha o achado #4 da revisão final da Fase 1A (o `RedisHealthIndicator` abria uma conexão nova a cada `/health`).

**Architecture:** `RedisModule` (global) expõe um cliente `ioredis` único via token `REDIS_CLIENT`, com ciclo de vida gerenciado (`RedisClientService extends Redis`, no mesmo padrão do `PrismaService`). `RiotModule` (global) compõe seis peças de responsabilidade única — `RiotRegionRouter`, `RiotHttpClient`, `RiotRetryService`, `RiotCacheService`, `RiotCircuitBreakerService`, `RiotRateLimiterService` — atrás de um único facade público, `RiotGatewayService`. Nenhuma dessas seis peças é exportada pelo módulo: **só o facade é acessível de fora**, tornando a regra "nunca acessar a Riot API fora do Gateway" uma garantia estrutural do DI do Nest, não só uma convenção. Um `RiotHealthIndicator` observa o estado do circuit breaker (sem gastar orçamento de rate limit) e é plugado no `/health` existente.

**Ordem de composição de uma chamada:** `circuitBreaker.execute(() => retry.execute(async () => { await rateLimiter.acquire(); return http.request(...); }))`. O circuit breaker fica por fora — uma sequência inteira de retries só conta como uma falha para ele se todas as tentativas se esgotarem. O rate limiter roda a cada tentativa individual (inclusive nos retries), porque cada uma é uma chamada HTTP real sujeita ao limite da aplicação.

**Escopo deliberado (YAGNI, documentado):** a Riot API tem limites de aplicação (compartilhados entre todos os endpoints) e limites por método (específicos de cada endpoint). Este plano implementa apenas o limite de **aplicação** (20 req/1s, 100 req/120s — os valores da chave de desenvolvimento), que é o gargalo real para os três endpoints que este plano consome. Limites por método ficam para quando o volume justificar. O corpo completo de uma partida (`RiotMatchDto.info`) não é modelado campo a campo aqui — isso é trabalho do Statistics/Timeline Engine (plano 4A) que sabe exatamente quais campos precisa; aqui ele é `Record<string, unknown>`, não `any`.

**Tech Stack:** tudo das Fases 1A/1B + `ioredis` (já instalado desde 1A), `fetch` nativo do Node 22 (sem dependência nova).

## Global Constraints

- Nunca usar `any`; nunca `console.log`; nunca ler `process.env` fora de `src/config/`; nunca Prisma fora de repositórios.
- **Nunca chamar a Riot API fora de `RiotGatewayService`** — as demais classes do módulo Riot não são exportadas.
- Testes unitários co-locados `src/**/*.spec.ts`; integração/e2e em `test/`.
- `RIOT_API_KEY` já existe e é opcional na validação de config (Fase 1A) — chamadas sem chave configurada falham no momento da chamada (erro tipado), não no boot, no mesmo espírito do `DiscordClientService`.
- Raiz do repositório: `C:\Users\mpaii\Documents\Claude\Nexus IA`, branch `main`, remote `origin`.
- Estado herdado: 37 testes unitários + 8 integração/e2e verdes, lint/build limpos, CI verde, bot Discord conectado e respondendo `/ping`.
- Docker (Postgres + Redis) deve estar de pé antes de qualquer task com testes de integração — **verificar com `docker compose ps` antes de despachar cada implementador**; se os containers pararem entre sessões, religar com `docker compose up -d` e aguardar `healthy`.

---

### Task 1: RedisModule compartilhado + refatoração do RedisHealthIndicator

**Files:**
- Create: `apps/backend/src/redis/redis.constants.ts`, `apps/backend/src/redis/redis-client.service.ts`, `apps/backend/src/redis/redis.module.ts`
- Modify: `apps/backend/src/health/redis.health.ts`, `apps/backend/src/app.module.ts`
- Test: `apps/backend/src/health/redis.health.spec.ts` (novo — este indicador nunca teve spec próprio, só cobertura indireta via e2e)

**Interfaces:**
- Consumes: `AppConfigService.redisUrl` (Fase 1A).
- Produces: token `REDIS_CLIENT: symbol`; `RedisClientService` (estende `Redis` do ioredis, implementa `OnModuleDestroy` chamando `quit()` — mesmo padrão do `PrismaService`); `RedisModule` `@Global()` exportando `REDIS_CLIENT`. Toda peça futura que precisar de Redis (cache do Riot Gateway, filas do plano 2A) injeta `@Inject(REDIS_CLIENT) private readonly redis: Redis` em vez de criar clientes novos.

- [ ] **Step 1: Escrever o teste do indicador refatorado (deve falhar)**

Criar `apps/backend/src/health/redis.health.spec.ts`:

```ts
import { HealthCheckError } from '@nestjs/terminus';
import Redis from 'ioredis';
import { RedisHealthIndicator } from './redis.health';

describe('RedisHealthIndicator', () => {
  const makeIndicator = (ping: jest.Mock): RedisHealthIndicator =>
    new RedisHealthIndicator({ ping } as unknown as Redis);

  it('reporta up quando o ping responde PONG', async () => {
    const indicator = makeIndicator(jest.fn().mockResolvedValue('PONG'));
    const result = await indicator.isHealthy('redis');
    expect(result.redis.status).toBe('up');
  });

  it('lança HealthCheckError quando o ping responde algo inesperado', async () => {
    const indicator = makeIndicator(jest.fn().mockResolvedValue('PANG'));
    await expect(indicator.isHealthy('redis')).rejects.toThrow(HealthCheckError);
  });

  it('lança HealthCheckError quando o ping rejeita', async () => {
    const indicator = makeIndicator(jest.fn().mockRejectedValue(new Error('conexão perdida')));
    await expect(indicator.isHealthy('redis')).rejects.toThrow(HealthCheckError);
  });

  it('não cria um client novo — usa o injetado', async () => {
    const ping = jest.fn().mockResolvedValue('PONG');
    const indicator = makeIndicator(ping);
    await indicator.isHealthy('redis');
    expect(ping).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- redis.health`
Esperado: FAIL — o construtor atual de `RedisHealthIndicator` espera `AppConfigService`, não um `Redis` fake.

- [ ] **Step 3: Implementar RedisModule**

Criar `apps/backend/src/redis/redis.constants.ts`:

```ts
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');
```

Criar `apps/backend/src/redis/redis-client.service.ts`:

```ts
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class RedisClientService extends Redis implements OnModuleDestroy {
  constructor(config: AppConfigService) {
    super(config.redisUrl);
  }

  async onModuleDestroy(): Promise<void> {
    await this.quit();
  }
}
```

Criar `apps/backend/src/redis/redis.module.ts`:

```ts
import { Global, Module } from '@nestjs/common';
import { RedisClientService } from './redis-client.service';
import { REDIS_CLIENT } from './redis.constants';

@Global()
@Module({
  providers: [RedisClientService, { provide: REDIS_CLIENT, useExisting: RedisClientService }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
```

- [ ] **Step 4: Refatorar RedisHealthIndicator**

Substituir o conteúdo de `apps/backend/src/health/redis.health.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const pong = await this.redis.ping();
      if (pong !== 'PONG') {
        throw new Error(`resposta inesperada: ${pong}`);
      }
      return this.getStatus(key, true);
    } catch {
      throw new HealthCheckError('Redis indisponível', this.getStatus(key, false));
    }
  }
}
```

- [ ] **Step 5: Adicionar RedisModule ao AppModule**

Modificar `apps/backend/src/app.module.ts` — adicionar o import `RedisModule` e incluí-lo no array `imports`, preservando `AppConfigModule`, `LoggerModule`, `PrismaModule`, `UsersModule`, `HealthModule`, `DiscordModule` e o `configure()` do `CorrelationIdMiddleware`:

```ts
import { RedisModule } from './redis/redis.module';
```

(adicionar ao array de imports, em qualquer posição — módulos `@Global()` não têm ordem significativa entre si).

- [ ] **Step 6: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (41: 37 anteriores + 4 novos).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8 — o `/health` continua respondendo igual; a troca de client é transparente).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 7: Commit**

```bash
git add apps/backend/src apps/backend/src/redis
git commit -m "feat: RedisModule compartilhado e RedisHealthIndicator sem reconectar a cada request"
```

---

### Task 2: RiotRegion e RiotRegionRouter

**Files:**
- Create: `apps/backend/src/riot/riot-region.ts`, `apps/backend/src/riot/riot-region-router.service.ts`
- Test: `apps/backend/src/riot/riot-region-router.service.spec.ts`

**Interfaces:**
- Consumes: nada (peça pura, sem dependências externas).
- Produces: `RIOT_PLATFORM_REGIONS` (array const com os 11 valores: `BR1, NA1, EUW1, EUN1, KR, JP1, LA1, LA2, OC1, TR1, RU` — mesmos valores do enum `Region` do Prisma, mantidos como uma segunda fonte deliberada porque este módulo não deve depender do Prisma nem em nível de tipo); `RiotPlatformRegion` (union type derivado do array); `RiotContinentalRegion` (`'americas' | 'asia' | 'europe'`); `RiotRegionRouter.platformHost(region)` → string minúscula (`'br1'`); `.continentalHost(region)` → `RiotContinentalRegion`. Consumido por `RiotHttpClient`/`RiotGatewayService` nas próximas tasks.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-region-router.service.spec.ts`:

```ts
import { RiotRegionRouter } from './riot-region-router.service';

describe('RiotRegionRouter', () => {
  const router = new RiotRegionRouter();

  it('converte a região para o host de plataforma em minúsculas', () => {
    expect(router.platformHost('BR1')).toBe('br1');
    expect(router.platformHost('EUW1')).toBe('euw1');
  });

  it('mapeia regiões das Américas para o cluster americas', () => {
    for (const region of ['NA1', 'BR1', 'LA1', 'LA2', 'OC1'] as const) {
      expect(router.continentalHost(region)).toBe('americas');
    }
  });

  it('mapeia regiões asiáticas para o cluster asia', () => {
    expect(router.continentalHost('KR')).toBe('asia');
    expect(router.continentalHost('JP1')).toBe('asia');
  });

  it('mapeia regiões europeias para o cluster europe', () => {
    for (const region of ['EUN1', 'EUW1', 'TR1', 'RU'] as const) {
      expect(router.continentalHost(region)).toBe('europe');
    }
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-region`
Esperado: FAIL — `Cannot find module './riot-region-router.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-region.ts`:

```ts
export const RIOT_PLATFORM_REGIONS = [
  'BR1',
  'NA1',
  'EUW1',
  'EUN1',
  'KR',
  'JP1',
  'LA1',
  'LA2',
  'OC1',
  'TR1',
  'RU',
] as const;

export type RiotPlatformRegion = (typeof RIOT_PLATFORM_REGIONS)[number];

export type RiotContinentalRegion = 'americas' | 'asia' | 'europe';
```

Criar `apps/backend/src/riot/riot-region-router.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { RiotContinentalRegion, RiotPlatformRegion } from './riot-region';

const CONTINENTAL_BY_PLATFORM: Record<RiotPlatformRegion, RiotContinentalRegion> = {
  NA1: 'americas',
  BR1: 'americas',
  LA1: 'americas',
  LA2: 'americas',
  OC1: 'americas',
  KR: 'asia',
  JP1: 'asia',
  EUN1: 'europe',
  EUW1: 'europe',
  TR1: 'europe',
  RU: 'europe',
};

@Injectable()
export class RiotRegionRouter {
  platformHost(region: RiotPlatformRegion): string {
    return region.toLowerCase();
  }

  continentalHost(region: RiotPlatformRegion): RiotContinentalRegion {
    return CONTINENTAL_BY_PLATFORM[region];
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (45).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotRegion e RiotRegionRouter (plataforma para cluster continental)"
```

---

### Task 3: RiotApiError e RiotHttpClient

**Files:**
- Create: `apps/backend/src/riot/riot-api.error.ts`, `apps/backend/src/riot/riot.constants.ts`, `apps/backend/src/riot/riot-http-client.service.ts`
- Test: `apps/backend/src/riot/riot-http-client.service.spec.ts`

**Interfaces:**
- Consumes: `AppConfigService.riotApiKey` (Fase 1A); token `RIOT_FETCH` (default: `fetch` global do Node).
- Produces: `RiotApiError extends Error` com `status: number` e `retryAfterSeconds?: number`; `RiotHttpClient.request<T>(routingHost: string, path: string): Promise<T>` — monta `https://{routingHost}.api.riotgames.com{path}`, envia header `X-Riot-Token`, lança `RiotApiError` em resposta não-2xx (populando `retryAfterSeconds` a partir do header `retry-after` quando presente) ou quando a chave não está configurada (`status: 0`). Consumido por `RiotGatewayService` (Task 8).

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-http-client.service.spec.ts`:

```ts
import { AppConfigService } from '../config/app-config.service';
import { RiotApiError } from './riot-api.error';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotFetch } from './riot.constants';

describe('RiotHttpClient', () => {
  const makeConfig = (riotApiKey: string | undefined): AppConfigService =>
    ({ riotApiKey }) as unknown as AppConfigService;

  const jsonResponse = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
    ({
      ok: (init.status ?? 200) < 300,
      status: init.status ?? 200,
      headers: { get: (name: string) => init.headers?.[name.toLowerCase()] ?? null },
      json: () => Promise.resolve(body),
    }) as unknown as Response;

  it('monta a URL com o host de roteamento e o header X-Riot-Token', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ ok: true }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as unknown as RiotFetch);

    await client.request('br1', '/lol/some/path');

    expect(fetchFn).toHaveBeenCalledWith(
      'https://br1.api.riotgames.com/lol/some/path',
      expect.objectContaining({ headers: { 'X-Riot-Token': 'RGAPI-teste' } }),
    );
  });

  it('retorna o corpo desserializado em respostas 2xx', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ puuid: 'abc' }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as unknown as RiotFetch);

    const result = await client.request<{ puuid: string }>('americas', '/riot/account/v1/x');

    expect(result).toEqual({ puuid: 'abc' });
  });

  it('lança RiotApiError com status em respostas não-2xx', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({}, { status: 404 }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as unknown as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({ status: 404 });
  });

  it('popula retryAfterSeconds a partir do header retry-after', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue(jsonResponse({}, { status: 429, headers: { 'retry-after': '3' } }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as unknown as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 3,
    });
  });

  it('lança RiotApiError com status 0 sem chamar fetch quando a chave não está configurada', async () => {
    const fetchFn = jest.fn();
    const client = new RiotHttpClient(makeConfig(undefined), fetchFn as unknown as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({ status: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('RiotApiError é instância de Error com name RiotApiError', () => {
    const err = new RiotApiError('falhou', 500);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('RiotApiError');
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-http-client`
Esperado: FAIL — módulos inexistentes.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-api.error.ts`:

```ts
export class RiotApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'RiotApiError';
  }
}
```

Criar `apps/backend/src/riot/riot.constants.ts`:

```ts
export const RIOT_FETCH = Symbol('RIOT_FETCH');
export type RiotFetch = typeof fetch;

export const RIOT_RETRY_SLEEP = Symbol('RIOT_RETRY_SLEEP');
export const RIOT_RATE_LIMIT_SLEEP = Symbol('RIOT_RATE_LIMIT_SLEEP');
export type RiotSleep = (ms: number) => Promise<void>;

export const RIOT_CIRCUIT_CLOCK = Symbol('RIOT_CIRCUIT_CLOCK');
export type RiotClock = () => number;

export const defaultRiotSleep: RiotSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
```

Criar `apps/backend/src/riot/riot-http-client.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { RiotApiError } from './riot-api.error';
import { RIOT_FETCH, RiotFetch } from './riot.constants';

@Injectable()
export class RiotHttpClient {
  constructor(
    private readonly config: AppConfigService,
    @Inject(RIOT_FETCH) private readonly fetchFn: RiotFetch,
  ) {}

  async request<T>(routingHost: string, path: string): Promise<T> {
    const apiKey = this.config.riotApiKey;
    if (apiKey === undefined) {
      throw new RiotApiError('RIOT_API_KEY não configurada', 0);
    }

    const response = await this.fetchFn(`https://${routingHost}.api.riotgames.com${path}`, {
      headers: { 'X-Riot-Token': apiKey },
    });

    if (!response.ok) {
      const retryAfterHeader = response.headers.get('retry-after');
      const retryAfterSeconds = retryAfterHeader !== null ? Number(retryAfterHeader) : undefined;
      throw new RiotApiError(`Riot API retornou ${response.status}`, response.status, retryAfterSeconds);
    }

    return (await response.json()) as T;
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (51).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotApiError e RiotHttpClient (transporte HTTP puro para a Riot API)"
```

---

### Task 4: RiotRetryService

**Files:**
- Create: `apps/backend/src/riot/riot-retry.service.ts`
- Test: `apps/backend/src/riot/riot-retry.service.spec.ts`

**Interfaces:**
- Consumes: `RiotApiError` (Task 3); token `RIOT_RETRY_SLEEP` (`RiotSleep`, Task 3); `LoggerService` (Fase 1A).
- Produces: `RiotRetryService.execute<T>(fn: () => Promise<T>): Promise<T>` — repete em `429`/`5xx` até 3 tentativas, honrando `retryAfterSeconds` quando presente ou backoff exponencial (500ms, 1000ms) caso contrário; relança imediatamente em erros não retentáveis (ex.: `404`) ou erros que não são `RiotApiError`. Consumido por `RiotGatewayService` (Task 8).

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-retry.service.spec.ts`:

```ts
import pino from 'pino';
import { LoggerService } from '../logger/logger.service';
import { RiotApiError } from './riot-api.error';
import { RiotRetryService } from './riot-retry.service';

describe('RiotRetryService', () => {
  let sleep: jest.Mock;
  let logger: LoggerService;
  let service: RiotRetryService;

  beforeEach(() => {
    sleep = jest.fn().mockResolvedValue(undefined);
    logger = new LoggerService(pino({ level: 'debug' }, { write: () => undefined }));
    service = new RiotRetryService(sleep, logger);
  });

  it('retorna o resultado sem retentar quando a primeira tentativa é bem-sucedida', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retenta em 429 honrando retryAfterSeconds em milissegundos', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new RiotApiError('rate limit', 429, 2))
      .mockResolvedValueOnce('ok');

    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('retenta em 5xx com backoff exponencial quando não há retry-after', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new RiotApiError('erro servidor', 503))
      .mockRejectedValueOnce(new RiotApiError('erro servidor', 503))
      .mockResolvedValueOnce('ok');

    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(sleep).toHaveBeenNthCalledWith(1, 500);
    expect(sleep).toHaveBeenNthCalledWith(2, 1000);
  });

  it('desiste após o máximo de tentativas e relança o último erro', async () => {
    const err = new RiotApiError('erro servidor', 503);
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('não retenta em erro não retentável (ex.: 404) e relança imediatamente', async () => {
    const err = new RiotApiError('não encontrado', 404);
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('relança imediatamente erros que não são RiotApiError', async () => {
    const err = new Error('erro genérico');
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-retry`
Esperado: FAIL — `Cannot find module './riot-retry.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-retry.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { LoggerService } from '../logger/logger.service';
import { RiotApiError } from './riot-api.error';
import { RIOT_RETRY_SLEEP, RiotSleep } from './riot.constants';

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;

@Injectable()
export class RiotRetryService {
  constructor(
    @Inject(RIOT_RETRY_SLEEP) private readonly sleep: RiotSleep,
    private readonly logger: LoggerService,
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (err) {
        attempt += 1;
        if (!(err instanceof RiotApiError) || !this.isRetryable(err) || attempt >= MAX_ATTEMPTS) {
          throw err;
        }
        const delayMs =
          err.retryAfterSeconds !== undefined
            ? err.retryAfterSeconds * 1000
            : BASE_DELAY_MS * 2 ** (attempt - 1);
        this.logger.warn(`Retentando chamada Riot (tentativa ${attempt})`, 'RiotRetry', {
          delayMs,
          status: err.status,
        });
        await this.sleep(delayMs);
      }
    }
  }

  private isRetryable(err: RiotApiError): boolean {
    return err.status === 429 || err.status >= 500;
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (57).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotRetryService com backoff exponencial e retry-after"
```

---

### Task 5: RiotCacheService

**Files:**
- Create: `apps/backend/src/riot/riot-cache.service.ts`
- Test: `apps/backend/src/riot/riot-cache.service.spec.ts`

**Interfaces:**
- Consumes: token `REDIS_CLIENT` (Task 1).
- Produces: `RiotCacheService.getOrSet<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T>` — lê do Redis, em hit desserializa e retorna sem chamar `fetcher`; em miss chama `fetcher`, grava com `EX ttlSeconds` e retorna o valor. Consumido por `RiotGatewayService` (Task 8).

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-cache.service.spec.ts`:

```ts
import Redis from 'ioredis';
import { RiotCacheService } from './riot-cache.service';

describe('RiotCacheService', () => {
  const makeRedis = (get: jest.Mock, set: jest.Mock): Redis => ({ get, set }) as unknown as Redis;

  it('retorna o valor em cache sem chamar o fetcher', async () => {
    const get = jest.fn().mockResolvedValue(JSON.stringify({ puuid: 'abc' }));
    const set = jest.fn();
    const service = new RiotCacheService(makeRedis(get, set));
    const fetcher = jest.fn();

    const result = await service.getOrSet('key', 60, fetcher);

    expect(result).toEqual({ puuid: 'abc' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('em miss chama o fetcher e grava no cache com o TTL informado', async () => {
    const get = jest.fn().mockResolvedValue(null);
    const set = jest.fn().mockResolvedValue('OK');
    const service = new RiotCacheService(makeRedis(get, set));
    const fetcher = jest.fn().mockResolvedValue({ puuid: 'novo' });

    const result = await service.getOrSet('key', 120, fetcher);

    expect(result).toEqual({ puuid: 'novo' });
    expect(set).toHaveBeenCalledWith('key', JSON.stringify({ puuid: 'novo' }), 'EX', 120);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-cache`
Esperado: FAIL — `Cannot find module './riot-cache.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-cache.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';

@Injectable()
export class RiotCacheService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async getOrSet<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = await this.redis.get(key);
    if (cached !== null) {
      return JSON.parse(cached) as T;
    }
    const value = await fetcher();
    await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    return value;
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (59).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotCacheService (cache read-through generico sobre Redis)"
```

---

### Task 6: RiotCircuitBreakerService

**Files:**
- Create: `apps/backend/src/riot/riot-circuit-breaker.service.ts`
- Test: `apps/backend/src/riot/riot-circuit-breaker.service.spec.ts`

**Interfaces:**
- Consumes: token `RIOT_CIRCUIT_CLOCK` (`RiotClock`, Task 3); `LoggerService`.
- Produces: `CircuitState` enum (`Closed | Open | HalfOpen`); `RiotCircuitOpenError extends Error`; `RiotCircuitBreakerService.execute<T>(fn: () => Promise<T>): Promise<T>` (fechado → executa; após 5 falhas seguidas → abre por 30s; após o timeout → half-open, uma tentativa; sucesso fecha, falha reabre); `.currentState: CircuitState` (getter). Consumido por `RiotGatewayService` (Task 8) e `RiotHealthIndicator` (Task 9) — este último só lê `currentState`, nunca chama `execute`.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-circuit-breaker.service.spec.ts`:

```ts
import pino from 'pino';
import { LoggerService } from '../logger/logger.service';
import { CircuitState, RiotCircuitBreakerService, RiotCircuitOpenError } from './riot-circuit-breaker.service';

describe('RiotCircuitBreakerService', () => {
  let now: number;
  let logger: LoggerService;
  let service: RiotCircuitBreakerService;

  beforeEach(() => {
    now = 0;
    logger = new LoggerService(pino({ level: 'debug' }, { write: () => undefined }));
    service = new RiotCircuitBreakerService(() => now, logger);
  });

  it('começa fechado e executa normalmente', async () => {
    expect(service.currentState).toBe(CircuitState.Closed);
    await expect(service.execute(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('abre após 5 falhas consecutivas', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    expect(service.currentState).toBe(CircuitState.Open);
  });

  it('rejeita imediatamente com RiotCircuitOpenError enquanto aberto, sem chamar fn', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    const fn = jest.fn();
    await expect(service.execute(fn)).rejects.toThrow(RiotCircuitOpenError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('vira half-open após o timeout e fecha em caso de sucesso', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    now += 30_001;
    await expect(service.execute(() => Promise.resolve('recuperou'))).resolves.toBe('recuperou');
    expect(service.currentState).toBe(CircuitState.Closed);
  });

  it('reabre imediatamente se a chamada half-open falhar', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    now += 30_001;
    await expect(service.execute(fail)).rejects.toThrow('falhou');
    expect(service.currentState).toBe(CircuitState.Open);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-circuit-breaker`
Esperado: FAIL — `Cannot find module './riot-circuit-breaker.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-circuit-breaker.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { LoggerService } from '../logger/logger.service';
import { RIOT_CIRCUIT_CLOCK, RiotClock } from './riot.constants';

export enum CircuitState {
  Closed = 'CLOSED',
  Open = 'OPEN',
  HalfOpen = 'HALF_OPEN',
}

export class RiotCircuitOpenError extends Error {
  constructor() {
    super('Circuit breaker da Riot API está aberto');
    this.name = 'RiotCircuitOpenError';
  }
}

const FAILURE_THRESHOLD = 5;
const RESET_TIMEOUT_MS = 30_000;

@Injectable()
export class RiotCircuitBreakerService {
  private state: CircuitState = CircuitState.Closed;
  private failureCount = 0;
  private openedAt = 0;

  constructor(
    @Inject(RIOT_CIRCUIT_CLOCK) private readonly now: RiotClock,
    private readonly logger: LoggerService,
  ) {}

  get currentState(): CircuitState {
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.Open) {
      if (this.now() - this.openedAt < RESET_TIMEOUT_MS) {
        throw new RiotCircuitOpenError();
      }
      this.state = CircuitState.HalfOpen;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure(err);
      throw err;
    }
  }

  private onSuccess(): void {
    this.state = CircuitState.Closed;
    this.failureCount = 0;
  }

  private onFailure(err: unknown): void {
    this.failureCount += 1;
    if (this.state === CircuitState.HalfOpen || this.failureCount >= FAILURE_THRESHOLD) {
      this.state = CircuitState.Open;
      this.openedAt = this.now();
      this.logger.error('Riot circuit breaker aberto', 'RiotCircuitBreaker', {
        err,
        failureCount: this.failureCount,
      });
    }
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (64).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotCircuitBreakerService (closed/open/half-open)"
```

---

### Task 7: RiotRateLimiterService

**Files:**
- Create: `apps/backend/src/riot/riot-rate-limiter.service.ts`
- Test: `apps/backend/src/riot/riot-rate-limiter.service.spec.ts`

**Interfaces:**
- Consumes: token `REDIS_CLIENT` (Task 1); token `RIOT_RATE_LIMIT_SLEEP` (`RiotSleep`, Task 3).
- Produces: `RiotRateLimiterService.acquire(): Promise<void>` — garante as duas janelas fixas do limite de aplicação da chave de desenvolvimento (20 requisições/1s, 100 requisições/120s) usando contadores no Redis (`INCR` + `EXPIRE` na primeira requisição da janela); quando uma janela estoura, aguarda o TTL restante (`PTTL`) antes de tentar de novo. Consumido dentro de cada tentativa individual do `RiotGatewayService` (Task 8) — inclusive nos retries.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-rate-limiter.service.spec.ts`:

```ts
import Redis from 'ioredis';
import { RiotRateLimiterService } from './riot-rate-limiter.service';

describe('RiotRateLimiterService', () => {
  const makeRedis = (incr: jest.Mock, expire: jest.Mock, pttl: jest.Mock): Redis =>
    ({ incr, expire, pttl }) as unknown as Redis;

  it('resolve sem dormir quando as duas janelas estão dentro do limite', async () => {
    const incr = jest.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(10);
    const expire = jest.fn();
    const pttl = jest.fn();
    const sleep = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, pttl), sleep);

    await service.acquire();

    expect(sleep).not.toHaveBeenCalled();
  });

  it('chama expire apenas quando é a primeira requisição da janela (count === 1)', async () => {
    const incr = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    const expire = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, jest.fn()), jest.fn());

    await service.acquire();

    expect(expire).toHaveBeenCalledWith('riot:ratelimit:app:1s', 1);
    expect(expire).toHaveBeenCalledWith('riot:ratelimit:app:120s', 120);
  });

  it('não chama expire quando a janela já estava aberta (count > 1)', async () => {
    const incr = jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(3);
    const expire = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, jest.fn()), jest.fn());

    await service.acquire();

    expect(expire).not.toHaveBeenCalled();
  });

  it('aguarda o PTTL da janela de 1s quando o limite de 20 é excedido, depois segue', async () => {
    const incr = jest
      .fn()
      .mockResolvedValueOnce(21) // 1ª checagem da janela de 1s: estourou
      .mockResolvedValueOnce(5) // retry da janela de 1s: ok
      .mockResolvedValueOnce(10); // janela de 120s: ok
    const pttl = jest.fn().mockResolvedValueOnce(400);
    const sleep = jest.fn().mockResolvedValue(undefined);
    const service = new RiotRateLimiterService(makeRedis(incr, jest.fn(), pttl), sleep);

    await service.acquire();

    expect(sleep).toHaveBeenCalledWith(400);
  });

  it('aguarda o PTTL da janela de 120s quando o limite de 100 é excedido', async () => {
    const incr = jest
      .fn()
      .mockResolvedValueOnce(5) // janela de 1s: ok
      .mockResolvedValueOnce(101) // 1ª checagem da janela de 120s: estourou
      .mockResolvedValueOnce(10); // retry da janela de 120s: ok
    const pttl = jest.fn().mockResolvedValueOnce(5000);
    const sleep = jest.fn().mockResolvedValue(undefined);
    const service = new RiotRateLimiterService(makeRedis(incr, jest.fn(), pttl), sleep);

    await service.acquire();

    expect(sleep).toHaveBeenCalledWith(5000);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-rate-limiter`
Esperado: FAIL — `Cannot find module './riot-rate-limiter.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-rate-limiter.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { RIOT_RATE_LIMIT_SLEEP, RiotSleep } from './riot.constants';

interface RateWindow {
  key: string;
  windowSeconds: number;
  limit: number;
}

const WINDOWS: RateWindow[] = [
  { key: 'riot:ratelimit:app:1s', windowSeconds: 1, limit: 20 },
  { key: 'riot:ratelimit:app:120s', windowSeconds: 120, limit: 100 },
];

@Injectable()
export class RiotRateLimiterService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(RIOT_RATE_LIMIT_SLEEP) private readonly sleep: RiotSleep,
  ) {}

  async acquire(): Promise<void> {
    for (const window of WINDOWS) {
      await this.waitForWindow(window);
    }
  }

  private async waitForWindow(window: RateWindow): Promise<void> {
    for (;;) {
      const count = await this.redis.incr(window.key);
      if (count === 1) {
        await this.redis.expire(window.key, window.windowSeconds);
      }
      if (count <= window.limit) {
        return;
      }
      const ttlMs = await this.redis.pttl(window.key);
      await this.sleep(ttlMs > 0 ? ttlMs : window.windowSeconds * 1000);
    }
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (69).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/riot
git commit -m "feat: RiotRateLimiterService (janelas fixas 20/1s e 100/120s via Redis)"
```

---

### Task 8: RiotGatewayService (facade) + DTOs + RiotModule

**Files:**
- Create: `apps/backend/src/riot/riot-gateway.dto.ts`, `apps/backend/src/riot/riot-gateway.service.ts`, `apps/backend/src/riot/riot.module.ts`
- Modify: `apps/backend/src/app.module.ts`
- Test: `apps/backend/src/riot/riot-gateway.service.spec.ts`

**Interfaces:**
- Consumes: `RiotHttpClient`, `RiotRateLimiterService`, `RiotRetryService`, `RiotCircuitBreakerService`, `RiotCacheService`, `RiotRegionRouter` (Tasks 2–7).
- Produces: `RiotAccountDto { puuid: string; gameName: string; tagLine: string }`; `RiotMatchDto { metadata: { matchId: string; participants: string[] }; info: Record<string, unknown> }`; `RiotGatewayService.getAccountByRiotId(gameName, tagLine, region): Promise<RiotAccountDto>` (cache 1h), `.getMatchIdsByPuuid(puuid, region, count = 20): Promise<string[]>` (sem cache — reflete o estado mais recente), `.getMatchById(matchId, region): Promise<RiotMatchDto>` (cache 7 dias — partida concluída nunca muda). `RiotModule` `@Global()` exportando **só** `RiotGatewayService` e `RiotHealthIndicator`. Este `RiotGatewayService` é o único ponto de entrada que os planos 1D e 2A vão consumir.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/riot/riot-gateway.service.spec.ts`:

```ts
import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';
import { RiotGatewayService } from './riot-gateway.service';

describe('RiotGatewayService', () => {
  let http: { request: jest.Mock };
  let rateLimiter: { acquire: jest.Mock };
  let retry: { execute: jest.Mock };
  let circuitBreaker: { execute: jest.Mock };
  let cache: { getOrSet: jest.Mock };
  let regionRouter: RiotRegionRouter;
  let gateway: RiotGatewayService;

  beforeEach(() => {
    http = { request: jest.fn() };
    rateLimiter = { acquire: jest.fn().mockResolvedValue(undefined) };
    retry = { execute: jest.fn((fn: () => Promise<unknown>) => fn()) };
    circuitBreaker = { execute: jest.fn((fn: () => Promise<unknown>) => fn()) };
    cache = { getOrSet: jest.fn((_key: string, _ttl: number, fetcher: () => Promise<unknown>) => fetcher()) };
    regionRouter = new RiotRegionRouter();

    gateway = new RiotGatewayService(
      http as unknown as RiotHttpClient,
      rateLimiter as unknown as RiotRateLimiterService,
      retry as unknown as RiotRetryService,
      circuitBreaker as unknown as RiotCircuitBreakerService,
      cache as unknown as RiotCacheService,
      regionRouter,
    );
  });

  it('getAccountByRiotId usa o host continental, cacheia por 1h e passa pelo circuit/retry/rate-limiter', async () => {
    http.request.mockResolvedValue({ puuid: 'p1', gameName: 'Faker', tagLine: 'BR1' });

    const result = await gateway.getAccountByRiotId('Faker', 'BR1', 'BR1');

    expect(cache.getOrSet).toHaveBeenCalledWith(
      expect.stringContaining('riot:account:americas:Faker:BR1'),
      3600,
      expect.any(Function),
    );
    expect(circuitBreaker.execute).toHaveBeenCalledTimes(1);
    expect(retry.execute).toHaveBeenCalledTimes(1);
    expect(rateLimiter.acquire).toHaveBeenCalledTimes(1);
    expect(http.request).toHaveBeenCalledWith('americas', '/riot/account/v1/accounts/by-riot-id/Faker/BR1');
    expect(result).toEqual({ puuid: 'p1', gameName: 'Faker', tagLine: 'BR1' });
  });

  it('getMatchIdsByPuuid NÃO usa cache e aplica o count na query string', async () => {
    http.request.mockResolvedValue(['BR1_1', 'BR1_2']);

    const result = await gateway.getMatchIdsByPuuid('puuid-1', 'BR1', 5);

    expect(cache.getOrSet).not.toHaveBeenCalled();
    expect(http.request).toHaveBeenCalledWith('americas', '/lol/match/v5/matches/by-puuid/puuid-1/ids?count=5');
    expect(result).toEqual(['BR1_1', 'BR1_2']);
  });

  it('getMatchById cacheia por 7 dias usando o id da partida como chave', async () => {
    http.request.mockResolvedValue({ metadata: { matchId: 'BR1_1', participants: [] }, info: {} });

    await gateway.getMatchById('BR1_1', 'BR1');

    expect(cache.getOrSet).toHaveBeenCalledWith('riot:match:BR1_1', 604_800, expect.any(Function));
    expect(http.request).toHaveBeenCalledWith('americas', '/lol/match/v5/matches/BR1_1');
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-gateway`
Esperado: FAIL — `Cannot find module './riot-gateway.service'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-gateway.dto.ts`:

```ts
export interface RiotAccountDto {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export interface RiotMatchDto {
  metadata: {
    matchId: string;
    participants: string[];
  };
  info: Record<string, unknown>;
}
```

Criar `apps/backend/src/riot/riot-gateway.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { RiotAccountDto, RiotMatchDto } from './riot-gateway.dto';
import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotPlatformRegion } from './riot-region';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';

const ACCOUNT_TTL_SECONDS = 3600;
const MATCH_TTL_SECONDS = 604_800;

@Injectable()
export class RiotGatewayService {
  constructor(
    private readonly http: RiotHttpClient,
    private readonly rateLimiter: RiotRateLimiterService,
    private readonly retry: RiotRetryService,
    private readonly circuitBreaker: RiotCircuitBreakerService,
    private readonly cache: RiotCacheService,
    private readonly regionRouter: RiotRegionRouter,
  ) {}

  async getAccountByRiotId(
    gameName: string,
    tagLine: string,
    region: RiotPlatformRegion,
  ): Promise<RiotAccountDto> {
    const host = this.regionRouter.continentalHost(region);
    const cacheKey = `riot:account:${host}:${gameName}:${tagLine}`;
    return this.cache.getOrSet(cacheKey, ACCOUNT_TTL_SECONDS, () =>
      this.guarded(() =>
        this.http.request<RiotAccountDto>(
          host,
          `/riot/account/v1/accounts/by-riot-id/${gameName}/${tagLine}`,
        ),
      ),
    );
  }

  async getMatchIdsByPuuid(puuid: string, region: RiotPlatformRegion, count = 20): Promise<string[]> {
    const host = this.regionRouter.continentalHost(region);
    return this.guarded(() =>
      this.http.request<string[]>(host, `/lol/match/v5/matches/by-puuid/${puuid}/ids?count=${count}`),
    );
  }

  async getMatchById(matchId: string, region: RiotPlatformRegion): Promise<RiotMatchDto> {
    const host = this.regionRouter.continentalHost(region);
    const cacheKey = `riot:match:${matchId}`;
    return this.cache.getOrSet(cacheKey, MATCH_TTL_SECONDS, () =>
      this.guarded(() => this.http.request<RiotMatchDto>(host, `/lol/match/v5/matches/${matchId}`)),
    );
  }

  private guarded<T>(fn: () => Promise<T>): Promise<T> {
    return this.circuitBreaker.execute(() =>
      this.retry.execute(async () => {
        await this.rateLimiter.acquire();
        return fn();
      }),
    );
  }
}
```

Criar `apps/backend/src/riot/riot.module.ts`:

```ts
import { Global, Module } from '@nestjs/common';
import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotGatewayService } from './riot-gateway.service';
import { RiotHealthIndicator } from './riot-health.indicator';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';
import {
  RIOT_CIRCUIT_CLOCK,
  RIOT_FETCH,
  RIOT_RATE_LIMIT_SLEEP,
  RIOT_RETRY_SLEEP,
  defaultRiotSleep,
} from './riot.constants';

@Global()
@Module({
  providers: [
    { provide: RIOT_FETCH, useValue: fetch },
    { provide: RIOT_RETRY_SLEEP, useValue: defaultRiotSleep },
    { provide: RIOT_RATE_LIMIT_SLEEP, useValue: defaultRiotSleep },
    { provide: RIOT_CIRCUIT_CLOCK, useValue: Date.now },
    RiotRegionRouter,
    RiotHttpClient,
    RiotRetryService,
    RiotCacheService,
    RiotCircuitBreakerService,
    RiotRateLimiterService,
    RiotGatewayService,
    RiotHealthIndicator,
  ],
  exports: [RiotGatewayService, RiotHealthIndicator],
})
export class RiotModule {}
```

**Nota importante:** `riot.module.ts` importa `RiotHealthIndicator` de `./riot-health.indicator`, arquivo que só é criado na Task 9. Isso é esperado e proposital — as duas tasks são adjacentes e o build só volta a compilar depois da Task 9. Não crie um stub para contornar isso; siga para o Step 4 e depois para a Task 9 na sequência.

- [ ] **Step 4: Adicionar RiotModule ao AppModule**

Modificar `apps/backend/src/app.module.ts` — adicionar o import `RiotModule` e incluí-lo no array `imports`, preservando todos os módulos existentes e o `configure()`:

```ts
import { RiotModule } from './riot/riot.module';
```

- [ ] **Step 5: Rodar o teste unitário do gateway (deve passar) e confirmar que o build ainda falha por falta do indicador**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-gateway`
Esperado: PASS (o spec do gateway não depende do indicador).

Rodar: `pnpm --filter @lol-nexus/backend build`
Esperado: FAIL — `Cannot find module './riot-health.indicator'` (referenciado por `riot.module.ts`). **Isto é esperado nesta task** — a Task 9 cria esse arquivo e o build volta a passar.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src
git commit -m "feat: RiotGatewayService (facade unico) e DTOs de conta/partida"
```

---

### Task 9: RiotHealthIndicator + integração com /health

**Files:**
- Create: `apps/backend/src/riot/riot-health.indicator.ts`
- Modify: `apps/backend/src/health/health.module.ts`, `apps/backend/src/health/health.controller.ts`, `apps/backend/test/health/health.e2e-spec.ts`
- Test: `apps/backend/src/riot/riot-health.indicator.spec.ts`

**Interfaces:**
- Consumes: `RiotCircuitBreakerService.currentState` (Task 6) — **nunca chama `execute`**, então checar a saúde nunca gasta orçamento de rate limit.
- Produces: `RiotHealthIndicator.isHealthy(key): HealthIndicatorResult` — `up` quando o circuito está `Closed` ou `HalfOpen`, lança `HealthCheckError` quando `Open`. Plugado no array de checks do `HealthController`, ao lado de `database` e `redis`.

- [ ] **Step 1: Escrever os testes (devem falhar)**

Criar `apps/backend/src/riot/riot-health.indicator.spec.ts`:

```ts
import { HealthCheckError } from '@nestjs/terminus';
import { CircuitState, RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHealthIndicator } from './riot-health.indicator';

describe('RiotHealthIndicator', () => {
  const makeBreaker = (state: CircuitState): RiotCircuitBreakerService =>
    ({ currentState: state }) as unknown as RiotCircuitBreakerService;

  it('reporta up quando o circuito está fechado', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.Closed));
    const result = indicator.isHealthy('riot');
    expect(result.riot.status).toBe('up');
  });

  it('reporta up quando o circuito está half-open', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.HalfOpen));
    expect(indicator.isHealthy('riot').riot.status).toBe('up');
  });

  it('lança HealthCheckError quando o circuito está aberto', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.Open));
    expect(() => indicator.isHealthy('riot')).toThrow(HealthCheckError);
  });
});
```

Modificar `apps/backend/test/health/health.e2e-spec.ts` — dentro do `it('responde 200 com banco e redis saudáveis', ...)` já existente, adicionar a linha após a asserção de `redis`:

```ts
    expect(res.body.details.riot.status).toBe('up');
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-health`
Esperado: FAIL — `Cannot find module './riot-health.indicator'`.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot/riot-health.indicator.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { CircuitState, RiotCircuitBreakerService } from './riot-circuit-breaker.service';

@Injectable()
export class RiotHealthIndicator extends HealthIndicator {
  constructor(private readonly circuitBreaker: RiotCircuitBreakerService) {
    super();
  }

  isHealthy(key: string): HealthIndicatorResult {
    const isOpen = this.circuitBreaker.currentState === CircuitState.Open;
    const result = this.getStatus(key, !isOpen, { state: this.circuitBreaker.currentState });
    if (isOpen) {
      throw new HealthCheckError('Riot API indisponível (circuit aberto)', result);
    }
    return result;
  }
}
```

Modificar `apps/backend/src/health/health.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { RiotModule } from '../riot/riot.module';
import { HealthController } from './health.controller';
import { PrismaHealthIndicator } from './prisma.health';
import { RedisHealthIndicator } from './redis.health';

@Module({
  imports: [TerminusModule, RiotModule],
  controllers: [HealthController],
  providers: [PrismaHealthIndicator, RedisHealthIndicator],
})
export class HealthModule {}
```

Modificar `apps/backend/src/health/health.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckResult, HealthCheckService } from '@nestjs/terminus';
import { RiotHealthIndicator } from '../riot/riot-health.indicator';
import { PrismaHealthIndicator } from './prisma.health';
import { RedisHealthIndicator } from './redis.health';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaIndicator: PrismaHealthIndicator,
    private readonly redisIndicator: RedisHealthIndicator,
    private readonly riotIndicator: RiotHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.prismaIndicator.isHealthy('database'),
      () => this.redisIndicator.isHealthy('redis'),
      () => this.riotIndicator.isHealthy('riot'),
    ]);
  }
}
```

- [ ] **Step 4: Rodar tudo**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (75: 72 anteriores — 69 até a Task 7 + 3 do RiotGatewayService na Task 8 — mais 3 novos deste indicador).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8 — `riot.status` agora `up` por padrão, circuito começa fechado).
Rodar: `pnpm --filter @lol-nexus/backend build` → sem erros (o `RiotModule` da Task 8 agora resolve).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src apps/backend/test
git commit -m "feat: RiotHealthIndicator plugado no /health (observa o circuit breaker sem gastar rate limit)"
```

---

### Task 10: Script de verificação manual + smoke test ao vivo + push/CI

**Files:**
- Create: `apps/backend/scripts/verify-riot-gateway.ts`
- Modify: `apps/backend/package.json` (script `verify:riot`)

**Interfaces:**
- Consumes: `RiotGatewayService` via `NestFactory.createApplicationContext(AppModule)`.
- Produces: uma ferramenta de manutenção permanente (não descartável) para exercitar o Riot Gateway manualmente contra a API real — útil sempre que alguém precisar confirmar que o Gateway funciona antes de existir qualquer feature (plano 1D) que o consuma de verdade.

- [ ] **Step 1: Criar o script**

Criar `apps/backend/scripts/verify-riot-gateway.ts`:

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { RIOT_PLATFORM_REGIONS, RiotPlatformRegion } from '../src/riot/riot-region';
import { RiotGatewayService } from '../src/riot/riot-gateway.service';

function isValidRegion(value: string): value is RiotPlatformRegion {
  return (RIOT_PLATFORM_REGIONS as readonly string[]).includes(value);
}

async function main(): Promise<void> {
  const [gameName, tagLine, region] = process.argv.slice(2);
  if (gameName === undefined || tagLine === undefined || region === undefined) {
    process.stderr.write(
      'Uso: pnpm verify:riot <gameName> <tagLine> <region>\nExemplo: pnpm verify:riot "Faker" "KR1" KR\n',
    );
    process.exitCode = 1;
    return;
  }
  if (!isValidRegion(region)) {
    process.stderr.write(`Região inválida: ${region}. Válidas: ${RIOT_PLATFORM_REGIONS.join(', ')}\n`);
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const gateway = app.get(RiotGatewayService);

  try {
    const account = await gateway.getAccountByRiotId(gameName, tagLine, region);
    logger.info('Conta encontrada', 'VerifyRiotGateway', { account });

    const matchIds = await gateway.getMatchIdsByPuuid(account.puuid, region, 5);
    logger.info('Partidas recentes', 'VerifyRiotGateway', { matchIds });

    if (matchIds.length > 0) {
      const match = await gateway.getMatchById(matchIds[0], region);
      logger.info('Detalhe da primeira partida', 'VerifyRiotGateway', {
        matchId: match.metadata.matchId,
        participantCount: match.metadata.participants.length,
      });
    }
  } finally {
    await app.close();
  }
}

void main();
```

- [ ] **Step 2: Adicionar o script ao package.json**

Em `apps/backend/package.json`, adicionar ao objeto `scripts`:

```json
    "verify:riot": "ts-node scripts/verify-riot-gateway.ts"
```

- [ ] **Step 3: Verificação ao vivo (requer chave Riot válida e um Riot ID real)**

**Antes de rodar:** confirmar com o usuário que `RIOT_API_KEY` no `.env` ainda é válida — chaves de desenvolvimento da Riot expiram a cada 24h e precisam ser renovadas em [developer.riotgames.com](https://developer.riotgames.com/). Pedir também um Riot ID real (gameName + tagLine) e a região da conta para testar — o endpoint Account-V1 só funciona com contas que existem de verdade.

Confirmar Docker de pé: `docker compose ps` (Postgres + Redis `healthy`).

Rodar:

```bash
pnpm --filter @lol-nexus/backend verify:riot "<gameName>" "<tagLine>" <REGION>
```

Se o `ts-node` reclamar de resolução de módulo (path fora de `src/`), rodar `pnpm --filter @lol-nexus/backend add -D tsconfig-paths` e prefixar o script com `-r tsconfig-paths/register`.

Esperado nos logs (JSON estruturado via pino): `"Conta encontrada"` com `puuid`, seguido de `"Partidas recentes"` com uma lista de IDs, seguido de `"Detalhe da primeira partida"` (se houver partidas). Se aparecer `RiotApiError` com `status: 401` ou `403`, a chave expirou — pedir uma nova ao usuário e repetir.

- [ ] **Step 4: Push e CI**

```bash
git add apps/backend/scripts apps/backend/package.json
git commit -m "feat: script de verificacao manual do Riot Gateway"
git push origin main
```

Confirmar CI verde: `gh run watch $(gh run list --limit 1 --json databaseId --jq '.[0].databaseId') --exit-status`

---

## Critérios de aceite da Fase 1C

- 75 testes unitários + 8 integração/e2e verdes; lint e build limpos; CI verde no remote.
- `/health` reporta `database`, `redis` e `riot`, todos `up` em condições normais.
- Nenhum módulo além de `src/riot/` importa `RiotHttpClient`, `RiotRateLimiterService`, `RiotRetryService`, `RiotCircuitBreakerService` ou `RiotCacheService` diretamente — só `RiotGatewayService` e `RiotHealthIndicator` são exportados de `RiotModule`.
- `pnpm verify:riot` confirma, com uma chave real, que conta → partidas → detalhe de partida funcionam ponta a ponta.
- Achado #4 da revisão final da Fase 1A (RedisHealthIndicator reconectando a cada request) fechado.

**Próximo plano:** `1D — Vinculação de conta` (`/vincular` → Riot ID → PUUID via `RiotGatewayService.getAccountByRiotId` → persistência em `RiotAccount` → `/perfil`) — depende de 1B (Discord) e 1C (este plano).
