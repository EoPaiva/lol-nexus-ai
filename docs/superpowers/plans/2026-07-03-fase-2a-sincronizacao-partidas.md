# Fase 2A — Sincronização de Partidas

**Data:** 2026-07-03
**Depende de:** 1D (Vinculação de Conta) ✅
**Escopo (roadmap geral):** Filas BullMQ (`riot-sync`, `match-import`), scheduler com
cooldown, match discovery sem duplicatas, importer (match + ranked).
**Fora de escopo aqui** (adiado para 4A por decisão já registrada no roadmap): Timeline,
Champion Mastery, Statistics Engine (cálculo de KDA/CS etc. — fica para 2B).

## Objetivo

Sem qualquer ação manual do usuário além de já ter feito `/vincular`, o sistema deve:
1. Descobrir periodicamente novas partidas dos usuários vinculados (sem re-consultar
   partidas já importadas).
2. Importar cada partida nova (dados brutos + participantes) no Postgres.
3. Manter o "ranked atual" (solo/flex, tier, rank, LP, wins/losses) de cada conta
   sincronizado.

Tudo orquestrado por duas filas BullMQ e um scheduler com cooldown, reaproveitando o
Riot Gateway da Fase 1C (nenhum acesso à Riot API fora dele).

## Decisões de arquitetura

- **`queueType` como `String`, não `enum`, no Postgres.** A Riot API é uma fonte externa
  fora do nosso controle; se ela adicionar um novo `queueType`, um `enum` do Postgres
  rejeitaria o insert e quebraria a sincronização inteira. `Region` continua `enum`
  porque é um conjunto fechado que nós é que definimos; `queueType` é um valor que a
  Riot decide.
- **Conexão Redis dedicada para BullMQ, nunca a `RedisClientService` compartilhada.**
  BullMQ exige `maxRetriesPerRequest: null` na conexão e usa comandos bloqueantes que
  não podem compartilhar conexão com o cache do Riot Gateway. O `QueueModule` cria sua
  própria conexão a partir da mesma `AppConfigService.redisUrl`.
- **Cooldown via chave Redis com TTL, não coluna no banco.** Evita migração adicional e
  reaproveita o padrão já usado pelo `RiotCacheService`. O scheduler roda a cada 5 min;
  o cooldown dura 4 min — sempre expira antes do próximo tick, mas protege contra
  sobreposição se um ciclo demorar mais que o esperado.
- **Dedup de match-import em duas camadas:** (1) `MatchDiscoveryService` só enfileira
  IDs que ainda não existem em `Match`; (2) o job usa `jobId: matchId` — BullMQ recusa
  um segundo job com o mesmo `jobId` enquanto o primeiro não for removido.
- **Participantes sem conta vinculada continuam sendo salvos** (`riotAccountId: null`) —
  o schema já foi desenhado assim na Fase 1A.

## Restrições globais (lembrete)

TypeScript estrito, nunca `any`; nunca `console.log`; nunca `process.env` fora do
config; nunca Prisma fora de repositórios; nunca Riot API fora do Gateway; toda entidade
com `createdAt`/`updatedAt`/soft delete; toda entrada externa validada.

---

## Task 1 — Schema: `RankedEntry` + `RiotAccountRepository.findAllActive`

**Arquivos:**
- `apps/backend/prisma/schema.prisma` (modificar)
- `apps/backend/prisma/migrations/<timestamp>_add_ranked_entry/migration.sql` (gerado)
- `apps/backend/src/riot-accounts/riot-account.repository.ts` (modificar)
- `apps/backend/src/riot-accounts/riot-account.repository.spec.ts` (novo, seguindo o
  padrão do `user.repository.spec.ts` criado na 1D-Task 1)

**Passos:**
1. Adicionar ao `schema.prisma`:
   ```prisma
   model RankedEntry {
     id            String      @id @default(uuid())
     riotAccountId String
     riotAccount   RiotAccount @relation(fields: [riotAccountId], references: [id])
     queueType     String
     tier          String
     rank          String
     leaguePoints  Int
     wins          Int
     losses        Int
     createdAt     DateTime    @default(now())
     updatedAt     DateTime    @updatedAt
     deletedAt     DateTime?

     @@unique([riotAccountId, queueType])
     @@index([deletedAt])
   }
   ```
   E adicionar `rankedEntries RankedEntry[]` ao model `RiotAccount`.
2. Rodar `pnpm --filter @lol-nexus/backend exec prisma migrate dev --name add_ranked_entry`.
3. Adicionar a `RiotAccountRepository`:
   ```ts
   findAllActive(): Promise<RiotAccount[]> {
     return this.prisma.riotAccount.findMany({ where: { deletedAt: null } });
   }
   ```
4. Teste unitário cobrindo `findAllActive` (mock do Prisma).

**Commit:** `feat: schema RankedEntry + RiotAccountRepository.findAllActive`

**Critérios de aceite:** migration aplicada limpa; `prisma validate` ok; teste novo verde;
suíte completa (95 unit + 11 integration/e2e) verde; lint limpo.

---

## Task 2 — `RiotGatewayService.getLeagueEntriesByPuuid`

**Arquivos:**
- `apps/backend/src/riot/riot-gateway.dto.ts` (modificar)
- `apps/backend/src/riot/riot-gateway.service.ts` (modificar)
- `apps/backend/src/riot/riot-gateway.service.spec.ts` (modificar)

**Passos:**
1. DTO:
   ```ts
   export interface RiotLeagueEntryDto {
     queueType: string;
     tier: string;
     rank: string;
     leaguePoints: number;
     wins: number;
     losses: number;
   }
   ```
2. Método no `RiotGatewayService` (usa `platformHost`, não `continentalHost` — League-V4
   é por plataforma, diferente de Account-V1/Match-V5):
   ```ts
   async getLeagueEntriesByPuuid(puuid: string, region: RiotPlatformRegion): Promise<RiotLeagueEntryDto[]> {
     const host = this.regionRouter.platformHost(region);
     return this.guarded(() =>
       this.http.request<RiotLeagueEntryDto[]>(host, `/lol/league/v4/entries/by-puuid/${puuid}`),
     );
   }
   ```
   Sem cache (volume já limitado pelo cooldown do scheduler; ranked muda com frequência
   dentro de uma sessão, cachear traria dado desatualizado sem ganho real).
3. Testes: mock de `http.request` retornando lista de entries; verificar que usa
   `platformHost` (host em minúsculo, ex. `br1`) e não `continentalHost`.

**Commit:** `feat: RiotGatewayService.getLeagueEntriesByPuuid`

**Critérios de aceite:** teste novo verde; suíte completa verde; lint limpo.

---

## Task 3 — QueueModule (BullMQ)

**Arquivos:**
- `apps/backend/package.json` (adicionar deps: `bullmq`, `@nestjs/bullmq`, `@nestjs/schedule`)
- `apps/backend/src/queue/queue.module.ts` (novo)
- `apps/backend/src/queue/queue.constants.ts` (novo)

**Passos:**
1. `pnpm --filter @lol-nexus/backend add bullmq @nestjs/bullmq @nestjs/schedule`.
2. `queue.constants.ts`:
   ```ts
   export const RIOT_SYNC_QUEUE = 'riot-sync';
   export const MATCH_IMPORT_QUEUE = 'match-import';
   ```
3. `queue.module.ts` — `@Global()`:
   ```ts
   @Global()
   @Module({
     imports: [
       BullModule.forRootAsync({
         inject: [AppConfigService],
         useFactory: (config: AppConfigService) => ({
           connection: { url: config.redisUrl, maxRetriesPerRequest: null },
         }),
       }),
       BullModule.registerQueue({ name: RIOT_SYNC_QUEUE }, { name: MATCH_IMPORT_QUEUE }),
     ],
     exports: [BullModule],
   })
   export class QueueModule {}
   ```
4. Importar `QueueModule` no `AppModule`.
5. Sem teste unitário dedicado (é configuração de infraestrutura, mesmo padrão do
   `RedisModule`/`PrismaModule`) — o boot da aplicação nos e2e existentes prova que a
   conexão resolve.

**Commit:** `feat: QueueModule com filas riot-sync e match-import (BullMQ)`

**Critérios de aceite:** `nest build` limpo; app sobe local (`start:dev`) sem erro de DI;
suíte completa verde; lint limpo.

---

## Task 4 — `MatchRepository` + `RankedEntryRepository`

**Arquivos:**
- `apps/backend/src/matches/match.repository.ts` (novo)
- `apps/backend/src/matches/match.repository.spec.ts` (novo)
- `apps/backend/src/matches/matches.module.ts` (novo, não-global)
- `apps/backend/src/ranked-entries/ranked-entry.repository.ts` (novo)
- `apps/backend/src/ranked-entries/ranked-entry.repository.spec.ts` (novo)
- `apps/backend/src/ranked-entries/ranked-entries.module.ts` (novo)
- `apps/backend/test/matches/match.repository.int-spec.ts` (novo)

**Passos:**
1. `MatchRepository`:
   ```ts
   @Injectable()
   export class MatchRepository {
     constructor(private readonly prisma: PrismaService) {}

     exists(matchId: string): Promise<boolean> {
       return this.prisma.match
         .findUnique({ where: { id: matchId }, select: { id: true } })
         .then((row) => row !== null);
     }

     upsertWithParticipants(
       match: { id: string; queueId: number; gameCreation: Date; gameDuration: number; gameVersion: string; rawData: object },
       participants: Array<{
         riotAccountId: string | null; puuid: string; championId: number; championName: string;
         teamId: number; lane: string; win: boolean; kills: number; deaths: number; assists: number;
         cs: number; goldEarned: number; visionScore: number; totalDamageToChampions: number;
       }>,
     ): Promise<void> {
       return this.prisma.$transaction(async (tx) => {
         await tx.match.upsert({ where: { id: match.id }, create: match, update: match });
         await tx.matchParticipant.createMany({
           data: participants.map((p) => ({ ...p, matchId: match.id })),
           skipDuplicates: true,
         });
       });
     }
   }
   ```
   (`skipDuplicates` + `@@unique([matchId, puuid])` é a segunda camada de defesa contra
   reimport parcial, além do `exists()` checado antes de enfileirar.)
2. `RankedEntryRepository`:
   ```ts
   @Injectable()
   export class RankedEntryRepository {
     constructor(private readonly prisma: PrismaService) {}

     upsertMany(riotAccountId: string, entries: Array<{ queueType: string; tier: string; rank: string; leaguePoints: number; wins: number; losses: number }>): Promise<void> {
       return this.prisma.$transaction(
         entries.map((entry) =>
           this.prisma.rankedEntry.upsert({
             where: { riotAccountId_queueType: { riotAccountId, queueType: entry.queueType } },
             create: { riotAccountId, ...entry },
             update: entry,
           }),
         ),
       ).then(() => undefined);
     }
   }
   ```
3. Testes unitários mockando Prisma (verificar `$transaction` chamado, shape dos dados).
4. Teste de integração para `MatchRepository.upsertWithParticipants`: cria `Match` com 2
   participantes, chama de novo com dado diferente para o mesmo `id`, confirma que
   atualiza (não duplica) e que `skipDuplicates` evita erro na segunda chamada com os
   mesmos participantes.

**Commit:** `feat: MatchRepository e RankedEntryRepository`

**Critérios de aceite:** testes novos (unit + integration) verdes; suíte completa verde;
lint limpo.

---

## Task 5 — Importador: `MatchImportService` + processor da fila `match-import`

**Arquivos:**
- `apps/backend/src/match-import/match-import.service.ts` (novo)
- `apps/backend/src/match-import/match-import.service.spec.ts` (novo)
- `apps/backend/src/match-import/match-import.mapper.ts` (novo)
- `apps/backend/src/match-import/match-import.mapper.spec.ts` (novo)
- `apps/backend/src/match-import/match-import.processor.ts` (novo, `@Processor('match-import')`)
- `apps/backend/src/match-import/match-import.module.ts` (novo, importa `MatchesModule` +
  `RiotAccountsModule`; `RiotModule`/`QueueModule` são globais)

**Passos:**
1. `match-import.mapper.ts` — função pura `mapRiotMatch(dto: RiotMatchDto, resolveRiotAccountId: (puuid: string) => string | null)` que lê `dto.info.participants` com
   leitura tipada explícita de cada campo necessário (`championId`, `championName`,
   `teamId`, `individualPosition` → `lane`, `win`, `kills`, `deaths`, `assists`,
   `totalMinionsKilled` + `neutralMinionsKilled` → `cs`, `goldEarned`, `visionScore`,
   `totalDamageDealtToChampions` → `totalDamageToChampions`, `puuid`), e monta
   `{ match, participants }` pronto para `MatchRepository.upsertWithParticipants`.
   Também lê `dto.info.queueId`, `dto.info.gameCreation` (epoch ms → `Date`),
   `dto.info.gameDuration`, `dto.info.gameVersion`, e usa o `RiotMatchDto` inteiro como
   `rawData`.
2. `MatchImportService.importMatch(matchId: string, region: RiotPlatformRegion): Promise<void>`:
   - se `MatchRepository.exists(matchId)` → retorna sem fazer nada (log info, idempotente);
   - senão: `gateway.getMatchById(matchId, region)`, resolve `riotAccountId` de cada
     participante via `riotAccounts.findActiveByPuuid(puuid)`, chama o mapper, persiste via
     `MatchRepository.upsertWithParticipants`.
3. `match-import.processor.ts`: `@Processor(MATCH_IMPORT_QUEUE)` com
   `process(job: Job<{ matchId: string; region: RiotPlatformRegion }>)` chamando
   `MatchImportService.importMatch`.

**Commit:** `feat: MatchImportService + processor da fila match-import`

**Critérios de aceite:** testes do mapper (com payload de partida real reduzido, 2-3
participantes) e do service (mock do gateway + repositories) verdes; suíte completa
verde; lint limpo.

---

## Task 6 — `MatchDiscoveryService` + `RiotSyncService` + processor da fila `riot-sync`

**Arquivos:**
- `apps/backend/src/match-discovery/match-discovery.service.ts` (novo)
- `apps/backend/src/match-discovery/match-discovery.service.spec.ts` (novo)
- `apps/backend/src/match-discovery/match-discovery.module.ts` (novo)
- `apps/backend/src/riot-sync/riot-sync.service.ts` (novo)
- `apps/backend/src/riot-sync/riot-sync.service.spec.ts` (novo)
- `apps/backend/src/riot-sync/riot-sync.processor.ts` (novo, `@Processor('riot-sync')`)
- `apps/backend/src/riot-sync/riot-sync.module.ts` (novo, importa `MatchDiscoveryModule`,
  `RiotAccountsModule`, `RankedEntriesModule`)

**Passos:**
1. `MatchDiscoveryService.discoverNewMatchIds(puuid: string, region: RiotPlatformRegion): Promise<string[]>`:
   chama `gateway.getMatchIdsByPuuid(puuid, region)`, filtra com
   `matchRepository.exists(id)` (via `Promise.all`), retorna só os que não existem.
2. `RiotSyncService.syncAccount(riotAccountId: string): Promise<void>`:
   - carrega a conta ativa (lança se não achar — conta pode ter sido soft-deleted entre
     o agendamento e a execução do job, aceitável como no-op silencioso com log);
   - `newMatchIds = discovery.discoverNewMatchIds(account.puuid, account.region)`;
   - para cada id novo, `matchImportQueue.add('import', { matchId, region: account.region }, { jobId: matchId })`;
   - `entries = gateway.getLeagueEntriesByPuuid(account.puuid, account.region)`;
   - `rankedEntries.upsertMany(account.id, entries)`.
3. Injeção da fila `match-import` dentro do `RiotSyncService` via
   `@InjectQueue(MATCH_IMPORT_QUEUE)`.
4. `riot-sync.processor.ts`: `@Processor(RIOT_SYNC_QUEUE)`,
   `process(job: Job<{ riotAccountId: string }>)` chama `RiotSyncService.syncAccount`.

**Commit:** `feat: MatchDiscoveryService + RiotSyncService + processor da fila riot-sync`

**Critérios de aceite:** testes com mocks de gateway/repositories/fila confirmando (a)
zero duplicata enfileirada para partidas já existentes, (b) `jobId` usado é o `matchId`,
(c) ranked entries persistidas; suíte completa verde; lint limpo.

---

## Task 7 — `SchedulerService` (cooldown + tick)

**Arquivos:**
- `apps/backend/src/scheduler/scheduler.service.ts` (novo)
- `apps/backend/src/scheduler/scheduler.service.spec.ts` (novo)
- `apps/backend/src/scheduler/scheduler.module.ts` (novo, importa `RiotAccountsModule`)
- `apps/backend/src/app.module.ts` (modificar — `ScheduleModule.forRoot()` +
  `SchedulerModule`)

**Passos:**
1. Constantes: `SCHEDULER_INTERVAL_MS = 5 * 60_000`, `SYNC_COOLDOWN_SECONDS = 240`.
2. `SchedulerService`:
   ```ts
   @Injectable()
   export class SchedulerService {
     constructor(
       private readonly riotAccounts: RiotAccountRepository,
       @InjectQueue(RIOT_SYNC_QUEUE) private readonly riotSyncQueue: Queue,
       @Inject(REDIS_CLIENT) private readonly redis: Redis,
       private readonly logger: LoggerService,
     ) {}

     @Interval(SCHEDULER_INTERVAL_MS)
     async tick(): Promise<void> {
       const accounts = await this.riotAccounts.findAllActive();
       for (const account of accounts) {
         const cooldownKey = `riot-sync:cooldown:${account.id}`;
         const acquired = await this.redis.set(cooldownKey, '1', 'EX', SYNC_COOLDOWN_SECONDS, 'NX');
         if (acquired === null) continue;
         await this.riotSyncQueue.add('sync', { riotAccountId: account.id }, { jobId: account.id });
       }
     }
   }
   ```
   `SET NX EX` garante atomicidade (check-and-set em uma operação Redis só).
3. Teste unitário: mock de `findAllActive` retornando 2 contas, mock do redis `set`
   retornando `'OK'` para uma e `null` para outra (cooldown ativo) — confirma que só uma
   é enfileirada.
4. `AppModule`: adicionar `ScheduleModule.forRoot()` aos imports e `SchedulerModule`.

**Commit:** `feat: SchedulerService com cooldown via Redis SET NX EX`

**Critérios de aceite:** teste novo verde; suíte completa verde; lint limpo; `nest build`
ok.

---

## Task 8 — Script `verify:sync` + verificação ao vivo + README + push/CI

**Arquivos:**
- `apps/backend/scripts/verify-riot-sync.ts` (novo)
- `apps/backend/package.json` (adicionar script `verify:sync`)
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Script `verify-riot-sync.ts`: recebe um `riotAccountId` real (a conta já vinculada de
   `uPaiva#Paiva`/BR1), chama `RiotSyncService.syncAccount(riotAccountId)` diretamente,
   depois consulta via Prisma quantas `Match`/`RankedEntry` foram criadas/atualizadas.
2. Rodar ao vivo (eu, diretamente): `pnpm --filter @lol-nexus/backend verify:sync <id>`
   com backend local rodando — confirmar no Postgres que partidas novas aparecem em
   `Match`/`MatchParticipant` e que `RankedEntry` foi populado.
3. Deixar o `start:dev` rodando alguns minutos e confirmar no log que
   `SchedulerService.tick()` dispara sozinho a cada 5 min e respeita o cooldown.
4. Atualizar `README.md` com "## Sincronização automática" descrevendo o fluxo
   scheduler → riot-sync → match-import.
5. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
6. Fechar ledger em `.superpowers/sdd/progress.md` com "FASE 2A COMPLETA".

**Commit:** `docs: verify:sync + documenta sincronização automática no README`

**Critérios de aceite:** verificação ao vivo confirmada; suíte completa verde; lint/build
limpos; CI verde após push.
