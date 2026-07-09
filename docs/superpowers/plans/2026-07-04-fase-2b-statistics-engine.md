# Fase 2B — Statistics Engine + Relatório Pós-Partida

**Data:** 2026-07-04
**Depende de:** 2A (Sincronização de Partidas) ✅
**Escopo (roadmap geral):** KDA, CS/min, gold/min, vision, KP, comparação histórica;
embed de relatório pós-partida no Discord; notificação automática.
**Fora de escopo aqui** (adiado para fases futuras, já registrado no roadmap): LP e
Estimated MMR no relatório (4B), Nota IA/Coach (3A/5A), Conquistas (6B), versão Premium
(6C), Timeline/objective/damage engines completos (4A).

## Objetivo

Assim que uma partida nova de um usuário vinculado é importada (Fase 2A), o sistema
calcula as estatísticas derivadas da partida, compara com o histórico do próprio jogador
(nunca com um valor fixo) e envia automaticamente um relatório pós-partida por DM no
Discord — sem o usuário precisar pedir.

## Decisões de arquitetura

- **"Nunca utilizar valores fixos" (restrição do prompt 019) → comparação sempre contra
  a média histórica do próprio jogador**, nunca contra uma constante hardcoded (tipo
  "CS/min médio é 7"). `HistoricalComparisonService` calcula a média das últimas N
  partidas do jogador (excluindo a atual) e usa essa média como baseline. Se o jogador
  não tem histórico suficiente (ex.: esta é a primeira partida importada dele — caso que
  a verificação ao vivo desta fase vai *de fato* exercitar, já que zeramos o banco no
  fim da 2A), a comparação retorna `null` por estatística, e o embed mostra uma mensagem
  de "primeira partida registrada" em vez de tentar comparar contra zero/NaN.
- **Sem barramento de eventos.** Só existe um consumidor da notificação de "partida
  importada" (o próprio `NotificationService`), então uma injeção direta de serviço
  (`MatchImportService` chama `NotificationService.notifyNewMatch(matchId)` após
  persistir) é mais simples que introduzir `@nestjs/event-emitter` para um único
  assinante — decisão YAGNI, revisitar apenas se um segundo consumidor aparecer.
- **Entrega por DM direta**, não por canal de servidor. Não existe ainda modelagem de
  configuração por Guild/canal (isso é Fase 6A — "Guilds, amigos e leaderboards"), então
  a única forma MVP de notificar automaticamente é `client.users.fetch(discordId).send(...)`.
  Falha ao enviar (DM fechada, conta saiu do servidor) é logada como warning, não lança
  erro — uma notificação falha não pode derrubar o import da partida.
- **`MatchParticipantRepository` novo, separado de `MatchRepository`.** `MatchRepository`
  (Fase 2A) é focado em escrita (upsert transacional); as leituras desta fase (buscar
  todos os participantes de uma partida para somar kills do time, buscar histórico de um
  jogador) são um padrão de acesso diferente o suficiente para merecer seu próprio
  repositório, seguindo o mesmo princípio de coesão já aplicado a
  `RiotAccountRepository`/`UserRepository`.
- **`StatisticsEngine` como funções puras**, não um serviço com DI — mesma decisão já
  tomada para `match-import.mapper.ts` na Fase 2A: cálculo determinístico sem I/O não
  precisa ser um provider do Nest, só uma função testável isoladamente.

## Restrições globais (lembrete)

TypeScript estrito, nunca `any`; nunca `console.log`; nunca `process.env` fora do
config; nunca Prisma fora de repositórios; nunca Riot API fora do Gateway; toda entidade
com `createdAt`/`updatedAt`/soft delete; toda entrada externa validada.

---

## Task 1 — `MatchParticipantRepository` + `MatchParticipantsModule`

**Arquivos:**
- `apps/backend/src/match-participants/match-participant.repository.ts` (novo)
- `apps/backend/src/match-participants/match-participant.repository.spec.ts` (novo)
- `apps/backend/src/match-participants/match-participants.module.ts` (novo, não-global)
- `apps/backend/test/match-participants/match-participant.repository.int-spec.ts` (novo)

**Passos:**
1. `MatchParticipantRepository`:
   ```ts
   @Injectable()
   export class MatchParticipantRepository {
     constructor(private readonly prisma: PrismaService) {}

     findByMatchId(matchId: string): Promise<MatchParticipant[]> {
       return this.prisma.matchParticipant.findMany({ where: { matchId } });
     }

     findRecentByRiotAccountId(
       riotAccountId: string,
       excludeMatchId: string,
       limit: number,
     ): Promise<MatchParticipant[]> {
       return this.prisma.matchParticipant.findMany({
         where: { riotAccountId, matchId: { not: excludeMatchId } },
         include: { match: true },
         orderBy: { match: { gameCreation: 'desc' } },
         take: limit,
       });
     }
   }
   ```
2. Módulo não-global, exporta `MatchParticipantRepository`, mesmo padrão de
   `MatchesModule`.
3. Teste unitário mockando Prisma (padrão `{ ... } as unknown as PrismaService`, NUNCA
   `jest.spyOn` sobre instância tipada — lição da Fase 2A-Task 4).
4. Teste de integração (Postgres real): cria uma partida com 4 participantes, confirma
   `findByMatchId` retorna os 4; cria 3 partidas antigas para o mesmo `riotAccountId` com
   `gameCreation` diferentes, confirma `findRecentByRiotAccountId` retorna em ordem
   decrescente de `gameCreation` e respeita `limit`/exclusão da partida atual. Cleanup no
   `afterEach` na ordem FK-segura (`matchParticipant` → `match` → `riotAccount` → `user`).

**Commit:** `feat: MatchParticipantRepository (leitura de participantes)`

**Critérios de aceite:** testes novos (unit + integration) verdes; suíte completa verde;
lint limpo.

---

## Task 2 — `StatisticsEngine` (funções puras)

**Arquivos:**
- `apps/backend/src/statistics/statistics-engine.ts` (novo)
- `apps/backend/src/statistics/statistics-engine.spec.ts` (novo)

**Passos:**
1. Funções puras, sem classe/DI:
   ```ts
   export function computeKda(kills: number, deaths: number, assists: number): number {
     return (kills + assists) / Math.max(deaths, 1);
   }

   export function computeCsPerMin(cs: number, gameDurationSeconds: number): number {
     return cs / (gameDurationSeconds / 60);
   }

   export function computeGoldPerMin(goldEarned: number, gameDurationSeconds: number): number {
     return goldEarned / (gameDurationSeconds / 60);
   }

   export function computeKillParticipation(kills: number, assists: number, teamKills: number): number {
     return teamKills === 0 ? 0 : (kills + assists) / teamKills;
   }

   export type Trend = 'up' | 'down' | 'stable';

   export function computeTrend(current: number, average: number): Trend {
     if (average === 0) return current === 0 ? 'stable' : 'up';
     const deltaRatio = (current - average) / average;
     if (deltaRatio > 0.05) return 'up';
     if (deltaRatio < -0.05) return 'down';
     return 'stable';
   }
   ```
2. Testes cobrindo: KDA com 0 mortes (não divide por zero, usa `Math.max(deaths,1)`);
   CS/min e Gold/min com durações variadas; KP com `teamKills = 0` (retorna 0, não NaN);
   `computeTrend` nas 3 faixas (up/down/stable) e no caso `average === 0`.

**Commit:** `feat: StatisticsEngine (KDA, CS/min, gold/min, KP, trend)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Nenhuma
constante de "valor de referência fixo" aparece neste arquivo — só razões/proporções
entre valores fornecidos pelo chamador.

---

## Task 3 — `HistoricalComparisonService`

**Arquivos:**
- `apps/backend/src/statistics/historical-comparison.service.ts` (novo)
- `apps/backend/src/statistics/historical-comparison.service.spec.ts` (novo)
- `apps/backend/src/statistics/statistics.module.ts` (novo, importa `MatchParticipantsModule`,
  exporta `HistoricalComparisonService`)

**Passos:**
1. Constante `HISTORY_SAMPLE_SIZE = 10` (últimas 10 partidas, não um valor de
   "referência de desempenho" — é só o tamanho da amostra usada para calcular a média do
   próprio jogador).
2. `HistoricalComparisonService.compare(riotAccountId, currentMatchId, current: { kda, csPerMin, goldPerMin, visionScore }): Promise<ComparisonResult | null>`:
   - busca `matchParticipants.findRecentByRiotAccountId(riotAccountId, currentMatchId, HISTORY_SAMPLE_SIZE)`;
   - se a lista vier vazia → retorna `null` (sem histórico ainda, não tenta calcular
     média de zero amostras);
   - senão, para cada partida histórica calcula kda/csPerMin/goldPerMin via
     `StatisticsEngine` (usa `match.gameDuration` de cada partida incluída via `include: { match: true }`
     da Task 1), tira a média de cada estatística, e monta:
     ```ts
     interface ComparisonResult {
       sampleSize: number;
       kda: { average: number; trend: Trend };
       csPerMin: { average: number; trend: Trend };
       goldPerMin: { average: number; trend: Trend };
       visionScore: { average: number; trend: Trend };
     }
     ```
     usando `computeTrend(current.X, average.X)` de cada estatística.
3. Testes: histórico vazio → `null`; histórico com 3 partidas → média calculada
   corretamente e trend correto para valores acima/abaixo/dentro da faixa de 5%; usa o
   mock de repositório no padrão `{ ... } as unknown as MatchParticipantRepository`.

**Commit:** `feat: HistoricalComparisonService (compara contra media do proprio jogador)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 4 — `PostGameReportService` + DTO

**Arquivos:**
- `apps/backend/src/post-game-report/post-game-report.dto.ts` (novo)
- `apps/backend/src/post-game-report/post-game-report.service.ts` (novo)
- `apps/backend/src/post-game-report/post-game-report.service.spec.ts` (novo)
- `apps/backend/src/post-game-report/post-game-report.module.ts` (novo, importa
  `MatchesModule`, `MatchParticipantsModule`, `StatisticsModule`)

**Passos:**
1. DTO:
   ```ts
   export interface PostGameReportDto {
     matchId: string;
     win: boolean;
     championName: string;
     kills: number;
     deaths: number;
     assists: number;
     kda: number;
     csPerMin: number;
     goldPerMin: number;
     visionScore: number;
     killParticipation: number;
     comparison: ComparisonResult | null;
   }
   ```
2. `PostGameReportService.buildReport(matchId: string, riotAccountId: string): Promise<PostGameReportDto>`:
   - carrega `match = matchRepository.findById(matchId)` — **adicionar `findById` ao
     `MatchRepository` da Fase 2A** (`apps/backend/src/matches/match.repository.ts`),
     ele só tinha `exists`/`upsertWithParticipants` até agora;
   - carrega `participants = matchParticipants.findByMatchId(matchId)`;
   - encontra `self = participants.find(p => p.riotAccountId === riotAccountId)` (lança
     `Error` se não encontrar — contrato interno, só é chamado para participantes que já
     sabemos existir);
   - `teamKills = participants.filter(p => p.teamId === self.teamId).reduce((sum, p) => sum + p.kills, 0)`;
   - calcula kda/csPerMin/goldPerMin/killParticipation via `StatisticsEngine` usando
     `match.gameDuration`;
   - `comparison = historicalComparison.compare(riotAccountId, matchId, { kda, csPerMin, goldPerMin, visionScore: self.visionScore })`;
   - monta e retorna o DTO.
3. Testes com mocks dos 3 repositórios/serviço injetados (padrão `as unknown as X`
   estabelecido).

**Commit:** `feat: PostGameReportService (orquestra estatisticas + comparacao)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 5 — `EmbedFactory.postGameReport` (embed do relatório)

**Arquivos:**
- `apps/backend/src/discord/ui/embed-factory.ts` (modificar)
- `apps/backend/src/discord/ui/embed-factory.spec.ts` (modificar)

**Passos:**
1. Novo método em `EmbedFactory`:
   ```ts
   postGameReport(dto: PostGameReportDto): EmbedBuilder {
     const tone = dto.win ? EmbedTone.Success : EmbedTone.Error;
     const embed = this.base(tone).setTitle(dto.win ? '🏆 Vitória' : '💀 Derrota').setDescription(dto.championName);
     embed.addFields(
       { name: '⚔ KDA', value: `${dto.kills}/${dto.deaths}/${dto.assists} (${dto.kda.toFixed(2)})`, inline: true },
       { name: '🌾 CS/min', value: dto.csPerMin.toFixed(1), inline: true },
       { name: '💰 Gold/min', value: dto.goldPerMin.toFixed(0), inline: true },
       { name: '👁 Vision', value: `${dto.visionScore}`, inline: true },
       { name: '🎯 KP', value: `${(dto.killParticipation * 100).toFixed(0)}%`, inline: true },
     );
     if (dto.comparison === null) {
       embed.addFields({ name: '📉 Comparação histórica', value: 'Primeira partida registrada — ainda sem histórico para comparar.' });
     } else {
       embed.addFields({ name: '📉 Comparação histórica', value: this.formatComparison(dto.comparison) });
     }
     return embed;
   }
   ```
   (implementar `formatComparison` como método privado que formata cada estatística com
   uma seta ↑/↓/→ conforme `trend`, ex.: `KDA: 3.20 ↑ (média: 2.10)`).
2. Testes cobrindo: embed com `win: true` (cor de sucesso), `win: false` (cor de erro),
   `comparison: null` (mensagem de "primeira partida"), `comparison` preenchido (setas
   corretas por trend).

**Commit:** `feat: EmbedFactory.postGameReport`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Nenhum
campo de fase futura (LP, Estimated MMR, Nota IA, Coach, Conquistas) aparece no embed.

---

## Task 6 — `NotificationService` (entrega por DM)

**Arquivos:**
- `apps/backend/src/notifications/notification.service.ts` (novo)
- `apps/backend/src/notifications/notification.service.spec.ts` (novo)
- `apps/backend/src/notifications/notifications.module.ts` (novo, importa
  `MatchParticipantsModule`, `RiotAccountsModule`, `UsersModule`, `PostGameReportModule`,
  `DiscordModule`)
- `apps/backend/src/discord/discord.module.ts` (modificar — adicionar `EmbedFactory` ao
  array `exports`, é o único ponto que falta para `NotificationsModule` conseguir
  injetar `EmbedFactory`; puramente aditivo)

**Passos:**
1. `NotificationService.notifyNewMatch(matchId: string): Promise<void>`:
   - `participants = matchParticipants.findByMatchId(matchId)`;
   - `linked = participants.filter(p => p.riotAccountId !== null)`;
   - para cada participante vinculado, em paralelo (`Promise.allSettled`, para que uma
     falha de DM não impeça as outras notificações):
     - `riotAccount = riotAccounts` — já temos `riotAccountId`, precisa do `userId`:
       usar um novo método `RiotAccountRepository.findById(riotAccountId)` (a Fase 2A já
       tem esse método, criado na Task 6 daquela fase — **reaproveitar, não recriar**);
     - `user = users.findById(riotAccount.userId)`;
     - `report = postGameReport.buildReport(matchId, riotAccountId)`;
     - `embed = embeds.postGameReport(report)`;
     - `discordUser = await client.users.fetch(user.discordId)`; `await discordUser.send({ embeds: [embed] })`;
     - em caso de erro em qualquer etapa deste participante específico, `logger.warn(...)`
       com o erro e o `riotAccountId`, e continua para os outros (não relança).
2. Injeta `@Inject(DISCORD_CLIENT) client: Client` (de `discord.constants`).
3. Testes: 2 participantes vinculados, ambos notificados com sucesso; 1 vinculado + 1
   não-vinculado (`riotAccountId: null`) → só o vinculado é processado; falha ao enviar
   para um usuário (mock de `.send()` rejeitando) → o outro ainda recebe a notificação
   (usa `Promise.allSettled`, não `Promise.all`).

**Commit:** `feat: NotificationService (notifica por DM apos partida importada)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 7 — Wire: `MatchImportService` dispara a notificação

**Arquivos:**
- `apps/backend/src/match-import/match-import.service.ts` (modificar)
- `apps/backend/src/match-import/match-import.service.spec.ts` (modificar)
- `apps/backend/src/match-import/match-import.module.ts` (modificar — importa
  `NotificationsModule`)

**Passos:**
1. Injeta `NotificationService` em `MatchImportService`.
2. Após `await this.matchRepository.upsertWithParticipants(match, participants);` e o
   log de sucesso, chama `await this.notifications.notifyNewMatch(matchId);` — dentro do
   mesmo `try` do fluxo de import; se a notificação falhar (o que não deveria acontecer,
   já que `NotificationService` captura seus próprios erros por participante), o erro
   ainda assim NÃO deve impedir que `importMatch` retorne normalmente — envolver a
   chamada em seu próprio `try/catch` com `logger.warn` no `catch`, como camada extra de
   defesa (o import da partida já está completo e persistido nesse ponto; uma falha na
   notificação nunca pode fazer o job da fila `match-import` ser marcado como falho e
   reprocessado).
3. Atualizar o teste existente do `MatchImportService` para injetar o mock de
   `NotificationService` e confirmar que `notifyNewMatch` é chamado com o `matchId`
   correto após a persistência.

**Commit:** `feat: MatchImportService aciona NotificationService apos importar partida`

**Critérios de aceite:** testes novos/atualizados verdes; suíte completa verde; lint
limpo; `nest build` ok.

---

## Task 8 — Script `verify:report` + verificação ao vivo + README + push/CI

**Arquivos:**
- `apps/backend/scripts/verify-post-game-report.ts` (novo)
- `apps/backend/package.json` (adicionar script `verify:report`)
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Script `verify-post-game-report.ts`: recebe `matchId` e `riotAccountId` via CLI,
   chama `PostGameReportService.buildReport(matchId, riotAccountId)` diretamente e loga
   o DTO completo via `LoggerService` (mesmo padrão de `verify-riot-sync.ts` —
   `NestFactory.createApplicationContext`, `try/finally { app.close() }`).
2. Verificação ao vivo (eu, diretamente, não subagente): relink da conta real
   (`uPaiva#Paiva`, BR1 — recriar via `/vincular` no Discord OU reseed direto via SQL,
   dependendo do estado do Postgres local no momento), subir `pnpm start:dev` de verdade
   (para o worker de notificação/import rodar continuamente, evitando o mesmo problema
   de corrida transitória já documentado na Fase 2A-Task 8), disparar uma sincronização
   real, e confirmar:
   - que ao menos uma partida nova é importada e o `NotificationService` tenta enviar a
     DM (log de sucesso ou de warning claro, sem exceção não tratada subindo até o
     worker da fila);
   - rodar `verify:report` manualmente contra o `matchId` importado para inspecionar o
     DTO completo, confirmando que `comparison` é `null` na primeira partida (sem
     histórico) e passa a ser preenchido a partir da segunda partida importada da mesma
     conta.
3. Atualizar `README.md` com uma seção "## Relatório pós-partida" descrevendo o fluxo
   estatísticas → comparação histórica → embed → DM automática.
4. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
5. Fechar ledger em `.superpowers/sdd/progress.md` com "FASE 2B COMPLETA".

**Commit:** `docs: verify:report + documenta relatorio pos-partida no README`

**Critérios de aceite:** verificação ao vivo confirmada (DM real recebida, comparação
histórica correta a partir da 2ª partida); suíte completa verde; lint/build limpos; CI
verde após push.

---

## Contagem cumulativa de testes (autoconferida antes de despachar)

Base ao final da 2A: **135 unit + 15 integration/e2e**.

| Task | unit novos | unit acumulado | integration/e2e novos | int/e2e acumulado |
|---|---|---|---|---|
| 1 | +2 | 137 | +2 | 17 |
| 2 | +8 | 145 | 0 | 17 |
| 3 | +4 | 149 | 0 | 17 |
| 4 | +3 | 152 | 0 | 17 |
| 5 | +4 | 156 | 0 | 17 |
| 6 | +3 | 159 | 0 | 17 |
| 7 | +1 (ajuste no teste existente, não necessariamente soma) | 160 | 0 | 17 |
| 8 | 0 | 160 | 0 | 17 |

(Números "novos" são estimativas mínimas — cada implementer pode adicionar mais casos de
borda; o que importa é o total nunca *cair*.)
