# Fase 4A — Timeline & Engines de Análise

**Data:** 2026-07-09
**Depende de:** 2B (Statistics Engine) ✅, 3A (AI Coach) ✅
**Escopo (roadmap geral):** Timeline import, objective/vision/damage/gold/farm engines,
teamfight engine, lane analyzer.
**Prompts cobertos:** 032, 073–079.
**Fora de escopo aqui** (adiado, já registrado no roadmap): Estimated MMR e Profile Engine
(4B — consome a saída destes engines), exposição em dashboard web (3B), narrativa/coach
avançado sobre os dados destes engines (5A), qualquer comando novo de Discord expondo
estes dados (nenhuma fase pediu isso ainda — os engines são a camada de cálculo,
consumida por fases futuras, exatamente como `StatisticsEngine` foi consumido por
`PostGameReportService` só na 2B).

## Objetivo

Ir além dos totais finais de partida (já cobertos por `StatisticsEngine`/2B) e calcular
métricas derivadas ricas a partir (a) dos dados brutos já persistidos em `Match.rawData` e
(b) de um novo recurso — o **Timeline** da partida (frames a cada minuto + eventos
granulares: kills, objetivos, wards, prédios) — que a Fase 2A nunca buscou. Sem Timeline,
não é possível saber *quem* participou de qual dragão, *quando* uma teamfight aconteceu,
ou a curva de gold/xp ao longo do tempo — só os totais finais.

## Decisões de arquitetura

- **Timeline é um novo fetch + uma nova tabela, não um campo a mais em `Match`.** A
  Riot API expõe `/lol/match/v5/matches/{matchId}/timeline` como endpoint separado do
  `/matches/{matchId}` já usado. Guardamos o JSON bruto em `MatchTimeline.rawData` (mesmo
  padrão de `Match.rawData`), com `matchId` como FK 1:1. Buscar e persistir a timeline é
  **best-effort e não-bloqueante** dentro de `MatchImportService.importMatch` — se falhar
  (timeout, 404 em partidas muito antigas, etc.), a partida e o relatório pós-partida
  continuam funcionando normalmente (a Timeline só alimenta os engines desta fase, nunca
  o fluxo já existente de 2B/3A). Mesmo princípio de isolamento de falha já usado para
  `NotificationService` dentro do import.
- **Engines são funções puras, sem DI**, mesma decisão já tomada para `StatisticsEngine`
  (2B) e `match-import.mapper.ts` (2A): cálculo determinístico sobre dados já buscados,
  sem I/O, testável isoladamente por entrada/saída.
- **Nenhuma coluna nova em `MatchParticipant`.** Os campos extras que os engines precisam
  (dano físico/mágico/verdadeiro, wards, dano a estruturas, etc.) já existem dentro de
  `Match.rawData` (persistido inteiro desde a 2A) — só não estavam extraídos porque nada
  os usava ainda. Em vez de inflar o schema relacional com dezenas de colunas de uso
  único, um **extractor puro** (`raw-participant.extractor.ts`) lê o `Match.rawData` (já
  tipado como `RiotMatchDto`) e devolve um objeto tipado `RawParticipantStats` por
  `puuid`. Mesmo princípio: o dado bruto já está persistido, só falta uma leitura tipada
  dele — igual ao `ContextBuilder` da 3A, que também nunca guardou nada novo, só
  reorganizou dado já existente.
- **Eventos da Timeline via união discriminada por `type`.** `TimelineEvent` é um union
  type (`ChampionKillEvent | EliteMonsterKillEvent | BuildingKillEvent | WardPlacedEvent |
  WardKillEvent`) discriminado pelo campo `type` da Riot API. Eventos de tipos não
  mapeados (`ITEM_PURCHASED`, `LEVEL_UP`, `SKILL_LEVEL_UP`, `GAME_END`, etc.) são
  ignorados pelo extractor — não interessam a nenhum engine desta fase.
- **Teamfight Engine por clustering temporal/espacial**, não por heurística de IA: agrupa
  eventos `CHAMPION_KILL` que ocorrem dentro de uma janela de tempo (`TEAMFIGHT_TIME_WINDOW_MS`)
  e distância (`TEAMFIGHT_DISTANCE_THRESHOLD`) um do outro na mesma sequência; um "fight"
  precisa de pelo menos `MIN_KILLS_FOR_TEAMFIGHT` abates para não classificar uma kill
  isolada de rota como teamfight. Constantes nomeadas, não mágicas soltas no código.
- **Lane Analyzer usa só os primeiros N frames da timeline** (early game, ~14 min por
  convenção da comunidade competitiva — constante `EARLY_GAME_CUTOFF_MS`) para comparar
  gold/XP/CS contra o oponente de rota (`teamPosition` igual, `teamId` diferente).
  Mid/late game usam os frames restantes até `MID_GAME_CUTOFF_MS`/fim da partida.
- **`RiotGatewayService.getMatchTimeline` usa o mesmo cache/rate-limit/retry/circuit
  breaker** que os demais métodos (`guarded`), TTL de cache igual ao de `getMatchById`
  (`MATCH_TTL_SECONDS` — a timeline de uma partida já finalizada nunca muda).

## Restrições globais (lembrete)

TypeScript estrito, nunca `any`; nunca `console.log`; nunca `process.env` fora do
config; nunca Prisma fora de repositórios; nunca Riot API fora do Gateway; toda entidade
com `createdAt`/`updatedAt`/soft delete; toda entrada externa validada.

---

## Task 1 — `RiotGatewayService.getMatchTimeline` + DTOs

**Arquivos:**
- `apps/backend/src/riot/riot-gateway.dto.ts` (modificar — adicionar `RiotMatchTimelineDto`)
- `apps/backend/src/riot/riot-gateway.service.ts` (modificar)
- `apps/backend/src/riot/riot-gateway.service.spec.ts` (modificar)

**Passos:**
1. DTO:
   ```ts
   export interface RiotMatchTimelineDto {
     metadata: { matchId: string; participants: string[] }; // puuids, index = participantId - 1
     info: {
       frameInterval: number;
       frames: Array<Record<string, unknown>>; // tipado a fundo no extractor (Task 4)
     };
   }
   ```
2. `RiotGatewayService.getMatchTimeline(matchId: string, region: RiotPlatformRegion): Promise<RiotMatchTimelineDto>`:
   - mesmo padrão de `getMatchById` (host continental, `cache.getOrSet` com
     `MATCH_TTL_SECONDS`, `guarded`), endpoint
     `/lol/match/v5/matches/${matchId}/timeline`, cache key `riot:timeline:${matchId}`.
3. Teste unitário seguindo o padrão exato do teste existente de `getMatchById` (mock de
   http/cache/rate-limiter/retry/circuit-breaker).

**Commit:** `feat: RiotGatewayService.getMatchTimeline`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 2 — Schema `MatchTimeline` + `MatchTimelineRepository`

**Arquivos:**
- `apps/backend/prisma/schema.prisma` (modificar)
- `apps/backend/prisma/migrations/<timestamp>_add_match_timeline/migration.sql` (gerado)
- `apps/backend/src/match-timeline/match-timeline.repository.ts` (novo)
- `apps/backend/src/match-timeline/match-timeline.repository.spec.ts` (novo)
- `apps/backend/src/match-timeline/match-timeline.module.ts` (novo, não-global)
- `apps/backend/test/match-timeline/match-timeline.repository.int-spec.ts` (novo)

**Passos:**
1. Model:
   ```prisma
   model MatchTimeline {
     matchId   String    @id
     match     Match     @relation(fields: [matchId], references: [id])
     rawData   Json
     createdAt DateTime  @default(now())
     updatedAt DateTime  @updatedAt
     deletedAt DateTime?

     @@index([deletedAt])
   }
   ```
   Adicionar `timeline MatchTimeline?` ao model `Match`.
2. `MatchTimelineRepository`:
   ```ts
   @Injectable()
   export class MatchTimelineRepository {
     constructor(private readonly prisma: PrismaService) {}

     upsert(matchId: string, rawData: object): Promise<void> {
       return this.prisma.matchTimeline
         .upsert({
           where: { matchId },
           create: { matchId, rawData },
           update: { rawData },
         })
         .then(() => undefined);
     }

     findByMatchId(matchId: string): Promise<MatchTimeline | null> {
       return this.prisma.matchTimeline.findUnique({ where: { matchId } });
     }
   }
   ```
3. Teste unitário (mock Prisma, padrão `as unknown as PrismaService`) + teste de
   integração (Postgres real: upsert cria, upsert de novo com `matchId` igual atualiza
   sem duplicar linha — confirmado por count).

**Commit:** `feat: schema MatchTimeline + MatchTimelineRepository`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo; migration
aplicada sem erro.

---

## Task 3 — Wire: `MatchImportService` busca e persiste a Timeline

**Arquivos:**
- `apps/backend/src/match-import/match-import.service.ts` (modificar)
- `apps/backend/src/match-import/match-import.service.spec.ts` (modificar)
- `apps/backend/src/match-import/match-import.module.ts` (modificar — importa
  `MatchTimelineModule`)

**Passos:**
1. Após `await this.matchRepository.upsertWithParticipants(...)` e antes da notificação
   (ordem não importa entre os dois, mas timeline primeiro é mais natural), buscar e
   persistir a timeline **em try/catch próprio**, com `logger.warn` no catch — o mesmo
   princípio já usado para a notificação: uma falha aqui nunca pode impedir o resto do
   import nem fazer o job da fila ser reprocessado:
   ```ts
   try {
     const timeline = await this.gateway.getMatchTimeline(matchId, region);
     await this.matchTimeline.upsert(matchId, timeline);
   } catch (error) {
     this.logger.warn('Falha ao buscar/persistir timeline da partida', 'MatchImportService', {
       matchId,
       error: error instanceof Error ? error.message : String(error),
     });
   }
   ```
2. Injeta `MatchTimelineRepository`.
3. Teste: timeline buscada e persistida com o `matchId` correto no caminho feliz; falha ao
   buscar timeline não impede `notifyNewMatch` de ser chamado nem lança do método
   (mesmo padrão de teste negativo já usado para notificação na 2B-Task 7).

**Commit:** `feat: MatchImportService busca e persiste timeline da partida`

**Critérios de aceite:** testes novos/atualizados verdes; suíte completa verde; lint
limpo; `nest build` ok.

---

## Task 4 — Tipos brutos + extractors (`raw-participant.extractor.ts`, `raw-timeline.extractor.ts`)

**Arquivos:**
- `apps/backend/src/analysis-engines/raw-match.types.ts` (novo)
- `apps/backend/src/analysis-engines/raw-participant.extractor.ts` (novo)
- `apps/backend/src/analysis-engines/raw-participant.extractor.spec.ts` (novo)
- `apps/backend/src/analysis-engines/raw-timeline.extractor.ts` (novo)
- `apps/backend/src/analysis-engines/raw-timeline.extractor.spec.ts` (novo)

**Fundação de todos os engines desta fase — nenhum outro task depende de I/O, só destes
tipos e funções puras.**

**Passos:**
1. `raw-match.types.ts` — tipos que espelham os campos estáveis e documentados da Riot
   Match-V5/Timeline-V5 API (só os campos que os engines desta fase realmente usam):
   ```ts
   export interface RawParticipantStats {
     puuid: string;
     teamId: number;
     teamPosition: string; // TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY ou '' se ARAM/custom
     win: boolean;
     physicalDamageDealtToChampions: number;
     magicDamageDealtToChampions: number;
     trueDamageDealtToChampions: number;
     totalDamageDealtToChampions: number;
     totalDamageTaken: number;
     damageSelfMitigated: number;
     damageDealtToBuildings: number;
     damageDealtToObjectives: number;
     damageDealtToTurrets: number;
     totalMinionsKilled: number;
     neutralMinionsKilled: number;
     wardsPlaced: number;
     wardsKilled: number;
     visionWardsBoughtInGame: number;
     visionScore: number;
     turretKills: number;
     inhibitorKills: number;
   }

   export interface RawTeamObjectives {
     teamId: number;
     win: boolean;
     dragonKills: number;
     baronKills: number;
     riftHeraldKills: number;
     towerKills: number;
     inhibitorKills: number;
   }

   export type TimelineEvent =
     | { type: 'CHAMPION_KILL'; timestamp: number; killerId: number; victimId: number; assistingParticipantIds: number[]; position: { x: number; y: number } }
     | { type: 'ELITE_MONSTER_KILL'; timestamp: number; killerId: number; monsterType: string; monsterSubType?: string; position: { x: number; y: number } }
     | { type: 'BUILDING_KILL'; timestamp: number; killerId: number; buildingType: string; laneType: string; towerType?: string; position: { x: number; y: number } }
     | { type: 'WARD_PLACED'; timestamp: number; creatorId: number; wardType: string }
     | { type: 'WARD_KILL'; timestamp: number; killerId: number; wardType: string };

   export interface TimelineParticipantFrame {
     participantId: number;
     totalGold: number;
     currentGold: number;
     level: number;
     xp: number;
     minionsKilled: number;
     jungleMinionsKilled: number;
     position: { x: number; y: number } | null;
   }

   export interface TimelineFrame {
     timestamp: number;
     participantFrames: TimelineParticipantFrame[]; // 10, indexadas por participantId via .find
     events: TimelineEvent[];
   }
   ```
2. `raw-participant.extractor.ts`:
   - `extractParticipantStats(rawMatch: RiotMatchDto, puuid: string): RawParticipantStats`
     — localiza o participante em `rawMatch.info.participants` por `puuid`, lança `Error`
     se não encontrar (contrato interno, só chamado para puuids que sabemos existir na
     partida — mesmo princípio já usado em `PostGameReportService`); lê cada campo com
     cast explícito e fallback `?? 0` para campos ausentes (proteção contra patches
     antigos da Riot API sem o campo).
   - `extractTeamObjectives(rawMatch: RiotMatchDto, teamId: number): RawTeamObjectives`
     — localiza o time em `rawMatch.info.teams`, lê `objectives.{dragon,baron,riftHerald,tower,inhibitor}.kills`,
     lança `Error` se o time não existir.
3. `raw-timeline.extractor.ts`:
   - `extractFrames(rawTimeline: RiotMatchTimelineDto): TimelineFrame[]` — mapeia
     `info.frames` para `TimelineFrame[]` tipado; dentro de cada frame, mapeia `events`
     filtrando só os 5 tipos conhecidos (união discriminada) via um `switch(event.type)`
     exaustivo com `default: return null` + `.filter((e): e is TimelineEvent => e !== null)`
     — eventos desconhecidos são descartados silenciosamente, não lançam erro (dado
     externo, formato pode mudar entre patches sem quebrar o sistema).
   - `participantIdForPuuid(rawTimeline: RiotMatchTimelineDto, puuid: string): number` —
     `rawTimeline.metadata.participants.indexOf(puuid) + 1` (participantId é 1-indexed na
     Riot API); lança `Error` se `indexOf` retornar -1.
4. Testes: extractor de participante com todos os campos presentes; campos ausentes
   (objeto parcial) caem no fallback `?? 0` em vez de `NaN`/`undefined`; puuid inexistente
   lança; extractor de time idem; extractor de timeline com mix de eventos conhecidos e
   desconhecidos (confirma que só os conhecidos sobrevivem ao filter, com o objeto exato
   esperado — não só a contagem); `participantIdForPuuid` com puuid presente e ausente.

**Commit:** `feat: extractors tipados de dados brutos de partida e timeline`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Nenhum
`any` nos extractors — tipos desconhecidos entram como `unknown`/`Record<string, unknown>`
e são estreitados campo a campo, mesmo padrão de `match-import.mapper.ts`.

---

## Task 5 — `ObjectiveEngine` (prompt 073)

**Arquivos:**
- `apps/backend/src/analysis-engines/objective-engine.ts` (novo)
- `apps/backend/src/analysis-engines/objective-engine.spec.ts` (novo)

**Passos:**
1. Funções puras operando sobre `RawTeamObjectives` (totais) + `TimelineEvent[]`
   (participação individual):
   ```ts
   export function summarizeTeamObjectives(objectives: RawTeamObjectives): {
     dragons: number; barons: number; heralds: number; towers: number; inhibitors: number;
   }

   export function countObjectiveParticipation(
     events: TimelineEvent[],
     participantId: number,
   ): { dragonsSecured: number; baronsSecured: number; heraldsSecured: number; towersSecured: number } {
     // ELITE_MONSTER_KILL com killerId === participantId, discriminado por monsterType
     // ('DRAGON' | 'BARON_NASHOR' | 'RIFTHERALD'); BUILDING_KILL com buildingType === 'TOWER_BUILDING'
   }

   export function hasSoul(objectives: RawTeamObjectives): boolean {
     return objectives.dragonKills >= 4; // regra estável: 4º dragão do time concede alma
   }
   ```
2. Testes: contagem de cada tipo de objetivo isoladamente (não soma tudo num só caso);
   `killerId` de outro participante não conta; `hasSoul` no limiar exato (3 → false, 4 →
   true) e acima (5 → true, sem "resetar").

**Commit:** `feat: ObjectiveEngine (dragoes, baroes, arautos, torres, participacao)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 6 — `VisionEngine` (prompt 074)

**Arquivos:**
- `apps/backend/src/analysis-engines/vision-engine.ts` (novo)
- `apps/backend/src/analysis-engines/vision-engine.spec.ts` (novo)

**Passos:**
1. Funções puras sobre `RawParticipantStats` + `TimelineEvent[]`:
   ```ts
   export function computeWardEfficiency(wardsPlaced: number, wardsKilled: number): number {
     return wardsPlaced === 0 ? 0 : wardsKilled / wardsPlaced;
   }

   export function computeVisionScorePerMin(visionScore: number, gameDurationSeconds: number): number {
     return visionScore / (gameDurationSeconds / 60); // mesma forma de computeCsPerMin (2B)
   }

   export function countWardEvents(
     events: TimelineEvent[],
     participantId: number,
   ): { placed: number; killed: number; controlWardsPlaced: number } {
     // WARD_PLACED (creatorId) e WARD_KILL (killerId); controlWardsPlaced = WARD_PLACED com wardType === 'CONTROL_WARD'
   }
   ```
2. **Sem "comparar com elo"** (item literal do prompt 074) nesta fase — exigiria dados
   agregados por elo/rank que não existem no sistema ainda (seria um valor de referência
   externo, e o roadmap já proíbe "nunca comparar com valor fixo"; a comparação correta,
   histórica, já existe via `HistoricalComparisonService` da 2B e continua sendo o
   mecanismo de comparação do produto). Registrar como decisão, não como pendência.
3. Testes: eficiência de wards com 0 wards colocadas (não divide por zero); vision/min com
   durações variadas; contagem de eventos de ward por participante, incluindo o caso de
   `wardType` não-CONTROL (não conta em `controlWardsPlaced`).

**Commit:** `feat: VisionEngine (vision score, eficiencia de wards, eventos)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 7 — `DamageEngine` (prompt 075)

**Arquivos:**
- `apps/backend/src/analysis-engines/damage-engine.ts` (novo)
- `apps/backend/src/analysis-engines/damage-engine.spec.ts` (novo)

**Passos:**
1. Funções puras sobre `RawParticipantStats`:
   ```ts
   export interface DamageDistribution {
     physical: number; magic: number; true: number; // proporções, somam 1 (ou 0 se total for 0)
   }

   export function computeDamageDistribution(stats: RawParticipantStats): DamageDistribution {
     const total = stats.totalDamageDealtToChampions;
     if (total === 0) return { physical: 0, magic: 0, true: 0 };
     return {
       physical: stats.physicalDamageDealtToChampions / total,
       magic: stats.magicDamageDealtToChampions / total,
       true: stats.trueDamageDealtToChampions / total,
     };
   }

   export function computeDamagePerMin(totalDamageDealtToChampions: number, gameDurationSeconds: number): number
   export function computeMitigationRatio(damageSelfMitigated: number, totalDamageTaken: number): number // mitigado / (mitigado + recebido), 0 se ambos 0
   export function computeObjectiveDamageShare(participantDamageToObjectives: number, teamTotalDamageToObjectives: number): number // 0 se time total for 0
   ```
2. Testes: distribuição soma 1 dentro de tolerância de ponto flutuante (usar
   `toBeCloseTo`); total 0 → distribuição toda zero (não `NaN`); mitigação com ambos 0 →
   0; share de dano a objetivos com total do time 0 → 0.

**Commit:** `feat: DamageEngine (distribuicao, mitigacao, participacao em objetivos)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 8 — `GoldEngine` (prompt 076)

**Arquivos:**
- `apps/backend/src/analysis-engines/gold-engine.ts` (novo)
- `apps/backend/src/analysis-engines/gold-engine.spec.ts` (novo)

**Passos:**
1. Funções puras sobre `TimelineParticipantFrame[]` (série temporal de um único
   participante, já filtrada/ordenada por quem chama):
   ```ts
   export interface GoldCurvePoint { timestamp: number; totalGold: number; xp: number; level: number; }

   export function buildGoldCurve(frames: TimelineParticipantFrame[], timestamps: number[]): GoldCurvePoint[]
   // zip 1:1 entre frames (já filtrados para o participantId) e os timestamps dos TimelineFrame de origem

   export function computeGoldDiffAtMinute(
     selfCurve: GoldCurvePoint[], opponentCurve: GoldCurvePoint[], minuteMs: number,
   ): number | null // null se nenhum dos dois tem frame nesse instante; diferença self - opponent no frame mais proximo <= minuteMs

   export const POWER_SPIKE_GOLD_DELTA_THRESHOLD = 1500;

   export function detectPowerSpikes(curve: GoldCurvePoint[]): number[] {
     // timestamps onde totalGold aumenta >= POWER_SPIKE_GOLD_DELTA_THRESHOLD entre frames consecutivos
     // (indica compra de item major, não farm gradual)
   }
   ```
2. Testes: curva construída corretamente a partir de frames+timestamps de tamanhos
   iguais; diff de gold em minuto sem frame correspondente → `null`; power spike
   detectado exatamente no ponto de salto (não em saltos abaixo do threshold, não
   duplicado no frame seguinte se o gold se mantém alto).

**Commit:** `feat: GoldEngine (curva de gold/xp, diferenca, power spikes)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 9 — `FarmEngine` (prompt 077)

**Arquivos:**
- `apps/backend/src/analysis-engines/farm-engine.ts` (novo)
- `apps/backend/src/analysis-engines/farm-engine.spec.ts` (novo)

**Passos:**
1. Reaproveita `computeCsPerMin` do `StatisticsEngine` (2B) — **não duplicar**, importar.
2. Funções novas puras:
   ```ts
   export function computeLaneJungleSplit(totalMinionsKilled: number, neutralMinionsKilled: number): {
     laneCs: number; jungleCs: number; jungleShare: number; // jungleShare = jungle / (lane+jungle), 0 se total 0
   }

   export function buildCsCurve(frames: TimelineParticipantFrame[], timestamps: number[]): Array<{ timestamp: number; cs: number }> {
     // cs = minionsKilled + jungleMinionsKilled por frame, mesmo padrao de zip do GoldEngine
   }

   export function computeCsDiffAtMinute(
     selfCurve: Array<{ timestamp: number; cs: number }>,
     opponentCurve: Array<{ timestamp: number; cs: number }>,
     minuteMs: number,
   ): number | null // mesmo contrato de computeGoldDiffAtMinute
   ```
3. Testes: split lane/jungle com jungle 0 (jungleShare 0, não NaN); curva de CS a partir
   de frames; diff de CS em minuto sem frame → `null`.

**Commit:** `feat: FarmEngine (split lane/jungle, curva de CS, diferenca)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Confirma
que `computeCsPerMin` foi importado do `StatisticsEngine`, não recriado.

---

## Task 10 — `TeamfightEngine` (prompt 078)

**Arquivos:**
- `apps/backend/src/analysis-engines/teamfight-engine.ts` (novo)
- `apps/backend/src/analysis-engines/teamfight-engine.spec.ts` (novo)

**Passos:**
1. Constantes nomeadas:
   ```ts
   export const TEAMFIGHT_TIME_WINDOW_MS = 15_000; // kills dentro desta janela uma da outra pertencem ao mesmo fight
   export const TEAMFIGHT_DISTANCE_THRESHOLD = 4000; // unidades de mapa (mapa tem ~15000x15000)
   export const MIN_KILLS_FOR_TEAMFIGHT = 3; // abaixo disso e uma skirmish/pick, nao teamfight
   ```
2. `detectTeamfights(championKillEvents: Extract<TimelineEvent, { type: 'CHAMPION_KILL' }>[]): Teamfight[]`:
   - ordena eventos por `timestamp`;
   - agrupa greedily: uma kill entra no cluster aberto se está dentro de
     `TEAMFIGHT_TIME_WINDOW_MS` da última kill do cluster E dentro de
     `TEAMFIGHT_DISTANCE_THRESHOLD` (distância euclidiana) da posição da última kill;
     senão fecha o cluster atual e abre um novo;
   - descarta clusters com menos de `MIN_KILLS_FOR_TEAMFIGHT` kills;
   - cada `Teamfight` resultante: `{ startTimestamp, endTimestamp, kills: number,
     participantIds: Set<number> (killers+vítimas+assists), killsByTeam: Record<number, number> }`
     — `killsByTeam` requer saber o `teamId` de cada `victimId`, então a função recebe
     também um segundo argumento `participantIdToTeamId: Map<number, number>` (montado
     pelo chamador a partir de `RawParticipantStats[]`, não pelo engine).
   - `participationRate(fight: Teamfight, participantId: number): boolean` — participou
     se está em `fight.participantIds`.
3. Testes: 3 kills próximas no tempo/espaço → 1 teamfight; 2 kills próximas → descartado
   (abaixo do mínimo); 2 kills longe no tempo → 2 clusters separados, cada um descartado
   se < mínimo; 2 kills próximas no tempo mas longe no espaço (ex.: uma em cada rota) →
   clusters separados (confirma que a distância importa, não só o tempo);
   `killsByTeam` correto quando os times matam em proporções desiguais.

**Commit:** `feat: TeamfightEngine (deteccao por clustering tempo+espaco)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 11 — `LaneAnalyzer` (prompt 079)

**Arquivos:**
- `apps/backend/src/analysis-engines/lane-analyzer.ts` (novo)
- `apps/backend/src/analysis-engines/lane-analyzer.spec.ts` (novo)

**Passos:**
1. Constantes nomeadas:
   ```ts
   export const EARLY_GAME_CUTOFF_MS = 14 * 60_000;
   export const MID_GAME_CUTOFF_MS = 25 * 60_000; // late game = tudo depois disso
   ```
2. `findLaneOpponent(participants: RawParticipantStats[], self: RawParticipantStats): RawParticipantStats | null`:
   - mesmo `teamPosition` (ex.: `'MIDDLE'`), `teamId` diferente; `null` se
     `teamPosition` for `''` (ARAM/custom, sem conceito de rota) ou não houver
     correspondente (ex.: composições assimétricas raras).
3. `splitGamePhases(frames: TimelineFrame[]): { early: TimelineFrame[]; mid: TimelineFrame[]; late: TimelineFrame[] }`
   usando os cutoffs acima sobre `frame.timestamp`.
4. `computeLanePressure(selfCurve: GoldCurvePoint[], opponentCurve: GoldCurvePoint[]): { averageGoldDiff: number; averageXpDiff: number }`
   — média das diferenças frame a frame (reaproveita o conceito de
   `computeGoldDiffAtMinute` do `GoldEngine`, mas agregado, não pontual); array vazio →
   `{ averageGoldDiff: 0, averageXpDiff: 0 }` (sem histórico, não `NaN`).
5. Testes: oponente de rota encontrado corretamente; `teamPosition` vazia → `null`; split
   de fases nos limites exatos (frame no timestamp igual ao cutoff cai na fase seguinte,
   comportamento documentado e testado, não ambíguo); pressão de rota com curvas vazias →
   zeros; pressão com valores mistos (alguns frames favoráveis, outros não) → média
   correta, não só o último valor.

**Commit:** `feat: LaneAnalyzer (oponente de rota, fases da partida, pressao)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 12 — Script `verify:analysis` + verificação ao vivo + README + push/CI

**Arquivos:**
- `apps/backend/scripts/verify-analysis-engines.ts` (novo)
- `apps/backend/package.json` (adicionar script `verify:analysis`)
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Script `verify-analysis-engines.ts`: recebe `matchId` e `riotAccountId` via CLI
   (mesmo padrão de `verify-report`/`verify-coach`), via
   `NestFactory.createApplicationContext`:
   - carrega `Match` (repositório) e `MatchTimeline` (repositório) pelo `matchId`;
   - se não houver timeline persistida (partida importada antes desta fase, ou timeline
     falhou no import), loga aviso claro e roda só os engines que não dependem dela
     (Objective totals, Vision sem eventos, Damage, Farm sem curva);
   - roda todos os 6 engines com os dados disponíveis e loga o resultado completo via
     `LoggerService` (não `console.log`).
2. Verificação ao vivo (eu, diretamente, não subagente): com `pnpm start:dev` rodando de
   verdade (worker persistente, evitando a race já documentada), aguardar uma partida
   nova ser importada (ou usar uma já existente cujo `matchId` já tenha timeline
   persistida por esta fase), rodar `verify:analysis` contra ela e confirmar:
   - a timeline foi de fato buscada e persistida no import (log de sucesso, sem
     exceção subindo);
   - os 6 engines produzem números plausíveis para uma partida real (ex.: soma de
     `dragonKills` de participação bate com o total do time; pelo menos uma teamfight
     detectada em partida com múltiplos abates próximos; curva de gold com pontos
     crescentes ao longo do tempo, não constante/zerada).
3. Atualizar `README.md` com seção "## Engines de análise" descrevendo Timeline import +
   os 6 engines, deixando explícito que ainda não há exposição em Discord/dashboard
   (fica para 3B/4B/5A) — só cálculo, testado e verificado ao vivo.
4. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
5. Fechar ledger em `.superpowers/sdd/progress.md` com "FASE 4A COMPLETA".

**Commit:** `docs: verify:analysis + documenta engines de analise no README`

**Critérios de aceite:** verificação ao vivo confirmada (timeline real persistida,
engines produzindo números plausíveis sobre partida real); suíte completa verde;
lint/build limpos; CI verde após push.

---

## Contagem cumulativa de testes (autoconferida antes de despachar)

Base ao final da Fase Canal: **286 unit + 29 integration/e2e**.

| Task | unit novos | unit acumulado | integration/e2e novos | int/e2e acumulado |
|---|---|---|---|---|
| 1 | +2 | 288 | 0 | 29 |
| 2 | +2 | 290 | +2 | 31 |
| 3 | +2 | 292 | 0 | 31 |
| 4 | +10 | 302 | 0 | 31 |
| 5 | +5 | 307 | 0 | 31 |
| 6 | +5 | 312 | 0 | 31 |
| 7 | +5 | 317 | 0 | 31 |
| 8 | +4 | 321 | 0 | 31 |
| 9 | +4 | 325 | 0 | 31 |
| 10 | +5 | 330 | 0 | 31 |
| 11 | +5 | 335 | 0 | 31 |
| 12 | 0 | 335 | 0 | 31 |

(Números "novos" são estimativas mínimas — cada implementer pode adicionar mais casos de
borda; o que importa é o total nunca *cair*.)
