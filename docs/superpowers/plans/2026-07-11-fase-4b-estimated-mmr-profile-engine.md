# Fase 4B — Estimated MMR + Profile Engine — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Calcular uma "MMR Estimada" (nunca oficial), um índice de consistência, uma
tendência de evolução e um perfil por Global/Campeão/Lane/Fila a partir do histórico de
partidas já persistido, e expor tudo isso no comando `/perfil`.

**Architecture:** Engines puras (mesmo padrão de `StatisticsEngine` da 2B e das
`analysis-engines` da 4A) operando sobre um novo tipo de domínio `MatchHistoryEntry`
derivado de `MatchParticipant` + `Match` já persistidos — sem nova tabela, sem
dependência de `MatchTimeline`. `ProfileService` (novo módulo `profile/`) orquestra
repository → mapper → engines. `PerfilCommand`/`EmbedFactory` expõem o resultado.

**Tech Stack:** NestJS 11, Prisma 6 (Postgres), Jest, discord.js 14 — mesmas dependências
já usadas no projeto, nenhuma nova.

**Spec:** `docs/superpowers/specs/2026-07-11-fase-4b-estimated-mmr-design.md` (aprovado).
**Depende de:** Fase 4A ✅. **Prompts cobertos:** 034, 081 (escopo reduzido), 086, 087, 088
(escopo reduzido).

## Global Constraints

- TypeScript estrito; nunca `any`.
- Nunca `console.log` — sempre `LoggerService`.
- Nunca acessar Prisma fora de repositórios (Repository Pattern).
- Toda função de engine é pura (sem DI, sem I/O) e testável isoladamente por entrada/saída.
- Nunca chamar a pontuação de "MMR oficial" — sempre **"MMR Estimada"** em qualquer texto
  voltado ao usuário, com o disclaimer de que é uma estimativa interna.
- Meta de cobertura de testes: 85%; a suíte completa deve permanecer verde após cada task
  e a contagem total de testes nunca deve cair.
- Nenhuma migration de banco nesta fase — todos os dados já existem em
  `MatchParticipant`/`Match`.

## Decisões de escopo (do spec, resumidas)

1. Sem força do oponente na MMR Estimada (custo de API por participante).
2. Profile Engine com 4 dimensões: Global, Campeão, Lane, Fila (Temporada/Patch ficam
   para a 4C).
3. Performance Score é auto-relativo (sem comparação com servidor/amigos/elo/patch).
4. `/perfil` é expandido nesta mesma fase para mostrar os resultados.
5. Todas as engines usam só colunas já persistidas em `MatchParticipant`/`Match` — não
   dependem de `MatchTimeline` (que só existe para partidas pós-4A).

---

## Task 1 — `MatchParticipantRepository.findHistoryByRiotAccountId`

**Arquivos:**
- `apps/backend/src/match-participants/match-participant.repository.ts` (modificar)
- `apps/backend/src/match-participants/match-participant.repository.spec.ts` (modificar)

**Interfaces:**
- Produz: `findHistoryByRiotAccountId(riotAccountId: string, limit: number): Promise<Prisma.MatchParticipantGetPayload<{ include: { match: { include: { participants: true } } } }>[]>` — mais recente primeiro (`gameCreation: 'desc'`), consumido pelo `ProfileService` (Task 8).

**Passos:**
1. Novo método no repositório (mesmo padrão de `findRecentByRiotAccountId` já existente,
   mas sem excluir nenhum `matchId` e incluindo TODOS os participantes de cada partida,
   necessário pra calcular `teamKills` depois no mapper):
   ```ts
   findHistoryByRiotAccountId(
     riotAccountId: string,
     limit: number,
   ): Promise<Prisma.MatchParticipantGetPayload<{ include: { match: { include: { participants: true } } } }>[]> {
     return this.prisma.matchParticipant.findMany({
       where: { riotAccountId },
       include: { match: { include: { participants: true } } },
       orderBy: { match: { gameCreation: 'desc' } },
       take: limit,
     });
   }
   ```
2. **Contrato de ordem:** o retorno é do mais recente para o mais antigo (`desc`), igual
   ao `findRecentByRiotAccountId` já existente — mantém consistência com o método
   irmão. Quem precisar de ordem cronológica (mais antiga primeiro) deve inverter
   explicitamente (isso acontece dentro do `ProfileEngine`, Task 7).
3. Teste unitário (mock de `PrismaService`, padrão `as unknown as PrismaService` já
   usado no arquivo): confirma que `findMany` é chamado com `where`, `include` e
   `orderBy` corretos e `take: limit`; teste separado confirma que histórico vazio
   (`findMany` mockado retornando `[]`) não lança, só retorna array vazio.

**Commit:** `feat: MatchParticipantRepository.findHistoryByRiotAccountId`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 2 — `profile-math.util.ts` (fundação matemática compartilhada)

**Arquivos:**
- `apps/backend/src/profile/profile-math.util.ts` (novo)
- `apps/backend/src/profile/profile-math.util.spec.ts` (novo)

**Nenhuma outra task depende de I/O — só destas funções puras, reaproveitadas pelas
engines das Tasks 4, 5 e 6.**

**Interfaces:**
- Produz: `clamp(value: number, min: number, max: number): number`,
  `average(values: number[]): number`, `coefficientOfVariation(values: number[]): number`,
  `computeWinrate(entries: Array<{ win: boolean }>): number` (retorna 0–100).

**Passos:**
1. Implementação:
   ```ts
   export function clamp(value: number, min: number, max: number): number {
     return Math.min(max, Math.max(min, value));
   }

   export function average(values: number[]): number {
     if (values.length === 0) return 0;
     return values.reduce((sum, v) => sum + v, 0) / values.length;
   }

   export function coefficientOfVariation(values: number[]): number {
     const mean = average(values);
     if (mean === 0) return 0;
     const variance = average(values.map((v) => (v - mean) ** 2));
     return Math.sqrt(variance) / mean;
   }

   export function computeWinrate(entries: Array<{ win: boolean }>): number {
     if (entries.length === 0) return 0;
     const wins = entries.filter((e) => e.win).length;
     return (wins / entries.length) * 100;
   }
   ```
2. Testes: `clamp` — valor abaixo do mínimo, acima do máximo, dentro do intervalo (3
   casos); `average` — array normal, array vazio → `0` (não `NaN`); `coefficientOfVariation`
   — valores variados (comparar com cálculo manual), média `0` → `0` (não `NaN`/`Infinity`),
   valores todos idênticos → `0` (variância zero); `computeWinrate` — mix de
   vitórias/derrotas, array vazio → `0`.

**Commit:** `feat: profile-math.util (clamp, average, coeficiente de variacao, winrate)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 3 — `profile.types.ts` + `PerformanceScoreEngine`

**Arquivos:**
- `apps/backend/src/profile/profile.types.ts` (novo)
- `apps/backend/src/profile/performance-score-engine.ts` (novo)
- `apps/backend/src/profile/performance-score-engine.spec.ts` (novo)

**Interfaces:**
- Consome: nada de I/O.
- Produz: tipo `MatchHistoryEntry` (contrato de entrada compartilhado por TODAS as
  engines desta fase — Tasks 4, 5, 6, 7); `computePerformanceScore(entry: MatchHistoryEntry): number` (0–100).

**Passos:**
1. `profile.types.ts` — o contrato de entrada único que todas as engines desta fase
   recebem (populado pelo mapper da Task 7):
   ```ts
   export interface MatchHistoryEntry {
     matchId: string;
     queueId: number;
     gameDuration: number; // segundos
     gameCreation: Date;
     championId: number;
     championName: string;
     lane: string; // 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY' | '' (ARAM/custom)
     win: boolean;
     kills: number;
     deaths: number;
     assists: number;
     cs: number;
     goldEarned: number;
     visionScore: number;
     teamKills: number; // soma de kills de todo o time nesta partida (para KP)
   }
   ```
2. `performance-score-engine.ts` — reaproveita `computeKda`, `computeCsPerMin`,
   `computeGoldPerMin`, `computeKillParticipation` de `../statistics/statistics-engine`
   (não duplicar):
   ```ts
   import { computeKda, computeCsPerMin, computeGoldPerMin, computeKillParticipation } from '../statistics/statistics-engine';
   import type { MatchHistoryEntry } from './profile.types';

   export function computePerformanceScore(entry: MatchHistoryEntry): number {
     const kda = computeKda(entry.kills, entry.deaths, entry.assists);
     const csPerMin = computeCsPerMin(entry.cs, entry.gameDuration);
     const goldPerMin = computeGoldPerMin(entry.goldEarned, entry.gameDuration);
     const visionPerMin = entry.visionScore / (entry.gameDuration / 60);
     const kp = computeKillParticipation(entry.kills, entry.assists, entry.teamKills);

     const kdaScore = Math.min(100, kda * 20);
     const csScore = Math.min(100, (csPerMin / 10) * 100);
     const goldScore = Math.min(100, (goldPerMin / 500) * 100);
     const visionScoreNorm = Math.min(100, (visionPerMin / 2) * 100);
     const kpScore = Math.min(100, kp * 100); // KP pode nominalmente passar de 100% (assists > teamKills em casos raros) — sempre clampado

     return kdaScore * 0.3 + csScore * 0.2 + goldScore * 0.2 + visionScoreNorm * 0.15 + kpScore * 0.15;
   }
   ```
3. Testes: cálculo de uma partida "realista" (valores médios, comparar com resultado
   calculado à mão); KDA muito alto (ex.: 10/1/5 → KDA 15) → `kdaScore` clampado em
   100, não `1500`; CS/min muito alto (ex.: 15) → `csScore` clampado em 100; gold/min
   muito alto (ex.: 800) → `goldScore` clampado em 100; vision/min muito alto (ex.: 5)
   → `visionScoreNorm` clampado em 100; **KP > 100%** (ex.: 0 kills, 10 assists,
   `teamKills = 5` → kp bruto = 2.0) → `kpScore` clampado em 100, não 200 — teste
   explícito desse caso, é uma pegadinha real da fórmula de KP herdada da 2B.

**Commit:** `feat: MatchHistoryEntry + PerformanceScoreEngine`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Confirma
que `computeKda`/`computeCsPerMin`/`computeGoldPerMin`/`computeKillParticipation` foram
importados de `statistics-engine`, não recriados.

---

## Task 4 — `ConsistencyEngine`

**Arquivos:**
- `apps/backend/src/profile/consistency-engine.ts` (novo)
- `apps/backend/src/profile/consistency-engine.spec.ts` (novo)

**Interfaces:**
- Consome: `MatchHistoryEntry` (Task 3), `average`/`coefficientOfVariation` (Task 2),
  `computeKda`/`computeCsPerMin`/`computeGoldPerMin`/`computeKillParticipation` (statistics-engine).
- Produz: `ConsistencyResult`, `computeConsistencyIndex(entries: MatchHistoryEntry[]): ConsistencyResult`, `MIN_MATCHES_FOR_CONSISTENCY`.

**Passos:**
1. Implementação:
   ```ts
   import { computeKda, computeCsPerMin, computeGoldPerMin, computeKillParticipation } from '../statistics/statistics-engine';
   import { average, coefficientOfVariation, clamp } from './profile-math.util';
   import type { MatchHistoryEntry } from './profile.types';

   export const MIN_MATCHES_FOR_CONSISTENCY = 5;

   export interface ConsistencyResult {
     hasEnoughData: boolean;
     index: number | null; // 0-100, null se hasEnoughData for false
   }

   export function computeConsistencyIndex(entries: MatchHistoryEntry[]): ConsistencyResult {
     if (entries.length < MIN_MATCHES_FOR_CONSISTENCY) {
       return { hasEnoughData: false, index: null };
     }

     const metricSeries: number[][] = [
       entries.map((e) => computeKda(e.kills, e.deaths, e.assists)),
       entries.map((e) => computeCsPerMin(e.cs, e.gameDuration)),
       entries.map((e) => computeGoldPerMin(e.goldEarned, e.gameDuration)),
       entries.map((e) => e.visionScore / (e.gameDuration / 60)),
       entries.map((e) => computeKillParticipation(e.kills, e.assists, e.teamKills)),
     ];

     const avgCv = average(metricSeries.map((series) => coefficientOfVariation(series)));
     return { hasEnoughData: true, index: clamp(100 - avgCv * 100, 0, 100) };
   }
   ```
2. Testes: menos de `MIN_MATCHES_FOR_CONSISTENCY` (ex.: 4 partidas) → `{ hasEnoughData: false, index: null }`; exatamente `MIN_MATCHES_FOR_CONSISTENCY` (5) → `hasEnoughData: true`; 5 partidas com métricas **idênticas** entre si → `index` próximo de 100 (CV ≈ 0 em todas as 5 séries); 5 partidas com métricas muito variadas (ex.: KDA alternando entre 0.5 e 8) → `index` visivelmente mais baixo que o caso idêntico (comparar os dois resultados no mesmo teste, não só valores soltos).

**Commit:** `feat: ConsistencyEngine`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 5 — `TrendEngine`

**Arquivos:**
- `apps/backend/src/profile/trend-engine.ts` (novo)
- `apps/backend/src/profile/trend-engine.spec.ts` (novo)

**Interfaces:**
- Consome: `average`/`coefficientOfVariation` (Task 2).
- Produz: `PerformanceTrend`, `TrendResult`, `analyzeTrend(performanceScoresChronological: number[]): TrendResult`, `MIN_MATCHES_FOR_TREND`, `TREND_STABILITY_THRESHOLD`, `OSCILLATION_CV_THRESHOLD`.

**Passos:**
1. Implementação (recebe os `performanceScore`s **em ordem cronológica ascendente** —
   mais antigo primeiro — contrato que o `ProfileEngine`, Task 7, garante ao chamar):
   ```ts
   import { average, coefficientOfVariation } from './profile-math.util';

   export type PerformanceTrend = 'subindo' | 'caindo' | 'estavel' | 'oscilando' | 'dados_insuficientes';

   export interface TrendResult {
     classification: PerformanceTrend;
     delta: number; // recentAvg - previousAvg; 0 se dados_insuficientes
   }

   export const MIN_MATCHES_FOR_TREND = 6;
   export const TREND_STABILITY_THRESHOLD = 5; // pontos de performanceScore (escala 0-100)
   export const OSCILLATION_CV_THRESHOLD = 0.4;

   export function analyzeTrend(performanceScoresChronological: number[]): TrendResult {
     if (performanceScoresChronological.length < MIN_MATCHES_FOR_TREND) {
       return { classification: 'dados_insuficientes', delta: 0 };
     }

     const windowSize = Math.min(10, Math.floor(performanceScoresChronological.length / 2));
     const recent = performanceScoresChronological.slice(-windowSize);
     const previous = performanceScoresChronological.slice(-windowSize * 2, -windowSize);
     const delta = average(recent) - average(previous);

     if (coefficientOfVariation(performanceScoresChronological) > OSCILLATION_CV_THRESHOLD) {
       return { classification: 'oscilando', delta };
     }
     if (Math.abs(delta) < TREND_STABILITY_THRESHOLD) {
       return { classification: 'estavel', delta };
     }
     return { classification: delta > 0 ? 'subindo' : 'caindo', delta };
   }
   ```
2. Testes: 5 partidas (abaixo de `MIN_MATCHES_FOR_TREND`) → `dados_insuficientes`,
   `delta: 0`; exatamente 6 partidas → classificação calculada normalmente (não cai
   no caso insuficiente); série com `janela recente` bem acima da `anterior` (ex.:
   anterior média 40, recente média 70) e baixa variação geral → `subindo`, `delta`
   positivo próximo de 30; série invertida (recente pior que anterior) → `caindo`;
   série com `delta` pequeno (dentro de `TREND_STABILITY_THRESHOLD`) mas baixa
   variação geral → `estavel`; série com alta variação geral (CV > 0.4, alternando
   muito partida a partida) mesmo com janelas de média parecida → `oscilando` (prova
   que o critério de oscilação tem prioridade sobre estável quando a variação é alta).

**Commit:** `feat: TrendEngine`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 6 — `EstimatedMmrEngine`

**Arquivos:**
- `apps/backend/src/profile/estimated-mmr-engine.ts` (novo)
- `apps/backend/src/profile/estimated-mmr-engine.spec.ts` (novo)

**Interfaces:**
- Consome: `clamp` (Task 2).
- Produz: `EstimatedMmrInputs`, `computeEstimatedMmr(inputs: EstimatedMmrInputs): number`, `ESTIMATED_MMR_BASELINE`, `ESTIMATED_MMR_MIN`, `ESTIMATED_MMR_MAX`.

**Passos:**
1. Implementação (fórmula documentada no spec — pesos heurísticos, não calibrados
   contra MMR real da Riot, que é privada):
   ```ts
   import { clamp } from './profile-math.util';

   export const ESTIMATED_MMR_BASELINE = 1000;
   export const ESTIMATED_MMR_MIN = 0;
   export const ESTIMATED_MMR_MAX = 3000;

   export interface EstimatedMmrInputs {
     avgPerformanceScore: number; // 0-100
     winratePct: number; // 0-100
     consistencyIndex: number | null; // 0-100, ou null se dados insuficientes
     trendDelta: number; // saida de analyzeTrend(...).delta
   }

   export function computeEstimatedMmr(inputs: EstimatedMmrInputs): number {
     const consistencyComponent = inputs.consistencyIndex ?? 50; // neutro se ainda nao ha dado suficiente

     const raw =
       ESTIMATED_MMR_BASELINE +
       (inputs.avgPerformanceScore - 50) * 8 +
       (inputs.winratePct - 50) * 6 +
       (consistencyComponent - 50) * 2 +
       inputs.trendDelta * 3;

     return clamp(raw, ESTIMATED_MMR_MIN, ESTIMATED_MMR_MAX);
   }
   ```
2. Testes: inputs neutros (`avgPerformanceScore: 50, winratePct: 50, consistencyIndex: 50, trendDelta: 0`) → exatamente `1000`; desempenho e winrate altos (ex.: `avgPerformanceScore: 90, winratePct: 70`) → valor acima de `1000` (calcular o valor exato esperado no teste, não só "maior que"); desempenho e winrate baixos → valor abaixo de `1000`; `consistencyIndex: null` → mesmo resultado que `consistencyIndex: 50` explícito (prova o fallback neutro); inputs extremos (`avgPerformanceScore: 100, winratePct: 100, consistencyIndex: 100, trendDelta: 100`) → resultado clampado em `ESTIMATED_MMR_MAX` (3000), não o valor bruto maior; inputs extremos opostos (todos `0`, `trendDelta` bem negativo) → clampado em `ESTIMATED_MMR_MIN` (0).

**Commit:** `feat: EstimatedMmrEngine`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 7 — `profile.mapper.ts` + `ProfileEngine` (`buildPlayerProfile`) + `queue-labels.ts`

**Arquivos:**
- `apps/backend/src/profile/profile.mapper.ts` (novo)
- `apps/backend/src/profile/profile.mapper.spec.ts` (novo)
- `apps/backend/src/profile/queue-labels.ts` (novo)
- `apps/backend/src/profile/queue-labels.spec.ts` (novo)
- `apps/backend/src/profile/profile-engine.ts` (novo)
- `apps/backend/src/profile/profile-engine.spec.ts` (novo)

**Interfaces:**
- Consome: `MatchHistoryEntry` (Task 3), `computePerformanceScore` (Task 3),
  `computeConsistencyIndex`/`ConsistencyResult` (Task 4), `analyzeTrend`/`TrendResult`
  (Task 5), `computeEstimatedMmr` (Task 6), `average`/`computeWinrate` (Task 2), o
  retorno de `MatchParticipantRepository.findHistoryByRiotAccountId` (Task 1, para o
  tipo de entrada do mapper).
- Produz: `toMatchHistoryEntry(row): MatchHistoryEntry`, `queueLabel(queueId: number): string`, `DimensionProfile`, `PlayerProfileDto`, `buildPlayerProfile(entriesDesc: MatchHistoryEntry[]): PlayerProfileDto`, `MIN_MATCHES_FOR_PROFILE`, `MIN_MATCHES_FOR_DIMENSION` — consumidos pelo `ProfileService` (Task 8).

**Passos:**
1. `queue-labels.ts` — mapa estático, sem dependência da Fase 4C:
   ```ts
   const QUEUE_LABELS: Record<number, string> = {
     400: 'Normal Draft',
     420: 'Ranked Solo/Duo',
     430: 'Normal Blind',
     440: 'Ranked Flex',
     450: 'ARAM',
     700: 'Clash',
     1750: 'Arena',
   };

   export function queueLabel(queueId: number): string {
     return QUEUE_LABELS[queueId] ?? `Fila ${queueId}`;
   }
   ```
   Teste: cada entrada conhecida do mapa retorna o rótulo certo; `queueId` desconhecido
   (ex.: `9999`) → `"Fila 9999"`.
2. `profile.mapper.ts` — converte a linha do Prisma (Task 1) em `MatchHistoryEntry`,
   calculando `teamKills` do mesmo jeito que `PostGameReportService.buildReport` já
   faz para a partida atual (aqui, para cada partida do histórico):
   ```ts
   import type { Prisma } from '@prisma/client';
   import type { MatchHistoryEntry } from './profile.types';

   type HistoryRow = Prisma.MatchParticipantGetPayload<{
     include: { match: { include: { participants: true } } };
   }>;

   export function toMatchHistoryEntry(row: HistoryRow): MatchHistoryEntry {
     const teamKills = row.match.participants
       .filter((p) => p.teamId === row.teamId)
       .reduce((sum, p) => sum + p.kills, 0);

     return {
       matchId: row.matchId,
       queueId: row.match.queueId,
       gameDuration: row.match.gameDuration,
       gameCreation: row.match.gameCreation,
       championId: row.championId,
       championName: row.championName,
       lane: row.lane,
       win: row.win,
       kills: row.kills,
       deaths: row.deaths,
       assists: row.assists,
       cs: row.cs,
       goldEarned: row.goldEarned,
       visionScore: row.visionScore,
       teamKills,
     };
   }
   ```
   Testes: `teamKills` soma corretamente as kills dos participantes do MESMO time,
   ignorando o time adversário (montar um fixture com 10 participantes, 2 times
   desiguais em kills, confirmar que só o time do `row` é somado); todos os campos
   do `MatchHistoryEntry` mapeados corretamente a partir de um fixture completo
   (comparação campo a campo, não só um subconjunto).
3. `profile-engine.ts`:
   ```ts
   import { computePerformanceScore } from './performance-score-engine';
   import { computeConsistencyIndex, type ConsistencyResult } from './consistency-engine';
   import { analyzeTrend, type TrendResult } from './trend-engine';
   import { computeEstimatedMmr } from './estimated-mmr-engine';
   import { average, computeWinrate } from './profile-math.util';
   import { queueLabel } from './queue-labels';
   import { computeKda, computeCsPerMin, computeGoldPerMin } from '../statistics/statistics-engine';
   import type { MatchHistoryEntry } from './profile.types';

   export const MIN_MATCHES_FOR_PROFILE = 5;
   export const MIN_MATCHES_FOR_DIMENSION = 3;

   export interface DimensionProfile {
     label: string;
     matchesPlayed: number;
     winratePct: number;
     avgKda: number;
     avgCsPerMin: number;
     avgGoldPerMin: number;
     avgVisionScore: number;
     estimatedMmr: number;
     consistency: ConsistencyResult;
     trend: TrendResult;
   }

   export interface PlayerProfileDto {
     hasEnoughData: boolean;
     global: DimensionProfile | null;
     byChampion: DimensionProfile[];
     byLane: DimensionProfile[];
     byQueue: DimensionProfile[];
   }

   export function buildPlayerProfile(entriesDesc: MatchHistoryEntry[]): PlayerProfileDto {
     if (entriesDesc.length < MIN_MATCHES_FOR_PROFILE) {
       return { hasEnoughData: false, global: null, byChampion: [], byLane: [], byQueue: [] };
     }

     const chronological = [...entriesDesc].reverse();

     const global = buildDimensionProfile('Global', chronological);
     const byChampion = groupAndBuild(chronological, (e) => e.championId, (_key, group) => group[0].championName);
     const byLane = groupAndBuild(chronological.filter((e) => e.lane !== ''), (e) => e.lane, (key) => key);
     const byQueue = groupAndBuild(chronological, (e) => e.queueId, (key) => queueLabel(key));

     return { hasEnoughData: true, global, byChampion, byLane, byQueue };
   }

   function buildDimensionProfile(label: string, entries: MatchHistoryEntry[]): DimensionProfile {
     const performanceScores = entries.map((e) => computePerformanceScore(e));
     const avgPerformanceScore = average(performanceScores);
     const winratePct = computeWinrate(entries);
     const consistency = computeConsistencyIndex(entries);
     const trend = analyzeTrend(performanceScores);
     const estimatedMmr = computeEstimatedMmr({
       avgPerformanceScore,
       winratePct,
       consistencyIndex: consistency.index,
       trendDelta: trend.delta,
     });

     return {
       label,
       matchesPlayed: entries.length,
       winratePct,
       avgKda: average(entries.map((e) => computeKda(e.kills, e.deaths, e.assists))),
       avgCsPerMin: average(entries.map((e) => computeCsPerMin(e.cs, e.gameDuration))),
       avgGoldPerMin: average(entries.map((e) => computeGoldPerMin(e.goldEarned, e.gameDuration))),
       avgVisionScore: average(entries.map((e) => e.visionScore)),
       estimatedMmr,
       consistency,
       trend,
     };
   }

   function groupAndBuild<K extends string | number>(
     entries: MatchHistoryEntry[],
     keyOf: (entry: MatchHistoryEntry) => K,
     labelOf: (key: K, group: MatchHistoryEntry[]) => string,
   ): DimensionProfile[] {
     const groups = new Map<K, MatchHistoryEntry[]>();
     for (const entry of entries) {
       const key = keyOf(entry);
       const group = groups.get(key) ?? [];
       group.push(entry);
       groups.set(key, group);
     }

     return Array.from(groups.entries())
       .filter(([, group]) => group.length >= MIN_MATCHES_FOR_DIMENSION)
       .map(([key, group]) => buildDimensionProfile(labelOf(key, group), group))
       .sort((a, b) => b.matchesPlayed - a.matchesPlayed);
   }
   ```
4. Testes: histórico com menos de `MIN_MATCHES_FOR_PROFILE` (4 partidas) →
   `{ hasEnoughData: false, global: null, byChampion: [], byLane: [], byQueue: [] }`;
   histórico com 5+ partidas do mesmo campeão/lane/fila → `global.matchesPlayed`
   igual ao total, `byChampion`/`byLane`/`byQueue` cada um com 1 entrada cobrindo
   tudo; histórico misto com um campeão jogado só 2 vezes (abaixo de
   `MIN_MATCHES_FOR_DIMENSION`) → esse campeão NÃO aparece em `byChampion` (mas as
   partidas dele continuam contando no `global`); partida com `lane === ''`
   (ARAM/custom) → excluída de `byLane`, mas conta no `global`; múltiplas filas →
   `byQueue` com rótulos via `queueLabel`, ordenado por `matchesPlayed` decrescente
   (montar fixture onde a fila com menos partidas apareceria primeiro se a ordenação
   estivesse errada, pra teste real, não só passar por acaso).

**Commit:** `feat: profile mapper, queue labels e ProfileEngine (Global/Campeao/Lane/Fila)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 8 — `ProfileService` + `profile.module.ts`

**Arquivos:**
- `apps/backend/src/profile/profile.service.ts` (novo)
- `apps/backend/src/profile/profile.service.spec.ts` (novo)
- `apps/backend/src/profile/profile.module.ts` (novo)

**Interfaces:**
- Consome: `MatchParticipantRepository.findHistoryByRiotAccountId` (Task 1),
  `toMatchHistoryEntry` (Task 7), `buildPlayerProfile` (Task 7).
- Produz: `ProfileService.buildProfile(riotAccountId: string): Promise<PlayerProfileDto>` — consumido pelo `PerfilCommand` (Task 9).

**Passos:**
1. Constante do recorte de histórico (200 partidas, conforme o spec):
   ```ts
   export const PROFILE_HISTORY_LIMIT = 200;
   ```
   (pode viver no topo de `profile.service.ts`, exportada para o teste confirmar o
   valor passado ao repositório.)
2. `profile.service.ts`:
   ```ts
   import { Injectable } from '@nestjs/common';
   import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
   import { toMatchHistoryEntry } from './profile.mapper';
   import { buildPlayerProfile, type PlayerProfileDto } from './profile-engine';

   export const PROFILE_HISTORY_LIMIT = 200;

   @Injectable()
   export class ProfileService {
     constructor(private readonly matchParticipants: MatchParticipantRepository) {}

     async buildProfile(riotAccountId: string): Promise<PlayerProfileDto> {
       const rows = await this.matchParticipants.findHistoryByRiotAccountId(riotAccountId, PROFILE_HISTORY_LIMIT);
       const entries = rows.map(toMatchHistoryEntry);
       return buildPlayerProfile(entries);
     }
   }
   ```
3. `profile.module.ts` (mesmo padrão de `PostGameReportModule`):
   ```ts
   import { Module } from '@nestjs/common';
   import { MatchParticipantsModule } from '../match-participants/match-participants.module';
   import { ProfileService } from './profile.service';

   @Module({
     imports: [MatchParticipantsModule],
     providers: [ProfileService],
     exports: [ProfileService],
   })
   export class ProfileModule {}
   ```
4. Testes (mock de `MatchParticipantRepository`, objeto literal com `jest.fn()`,
   cast único `unknown as MatchParticipantRepository`, mesmo padrão já estabelecido
   no projeto): `buildProfile` chama `findHistoryByRiotAccountId` com o
   `riotAccountId` recebido e `PROFILE_HISTORY_LIMIT`; histórico vazio (`[]`) →
   `hasEnoughData: false` propagado do `ProfileEngine` (prova a integração
   ponta a ponta, não só que a função foi chamada).

**Commit:** `feat: ProfileService + profile.module`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo; `nest
build` ok.

---

## Task 9 — Discord: `PerfilCommand` + `EmbedFactory.playerProfile`

**Arquivos:**
- `apps/backend/src/discord/commands/perfil.command.ts` (modificar)
- `apps/backend/src/discord/commands/perfil.command.spec.ts` (modificar)
- `apps/backend/src/discord/ui/embed-factory.ts` (modificar)
- `apps/backend/src/discord/ui/embed-factory.spec.ts` (modificar)
- `apps/backend/src/discord/discord.module.ts` (modificar — importa `ProfileModule`)

**Interfaces:**
- Consome: `ProfileService.buildProfile` (Task 8), `PlayerProfileDto`/`DimensionProfile`
  (Task 7), `PerformanceTrend` (Task 5).
- Produz: `EmbedFactory.playerProfile(riotAccount: RiotAccount, profile: PlayerProfileDto): EmbedBuilder`.

**Passos:**
1. `EmbedFactory.playerProfile` (novo método, mesmo arquivo de `postGameReport`/`coachAnalysis`):
   ```ts
   import type { RiotAccount } from '@prisma/client';
   import type { PlayerProfileDto } from '../../profile/profile-engine';
   import type { PerformanceTrend } from '../../profile/trend-engine';

   // dentro da classe EmbedFactory:
   playerProfile(riotAccount: RiotAccount, profile: PlayerProfileDto): EmbedBuilder {
     const embed = this.base(EmbedTone.Info)
       .setTitle('📊 Perfil')
       .setDescription(`${riotAccount.gameName}#${riotAccount.tagLine} (${riotAccount.region})`);

     if (!profile.hasEnoughData || profile.global === null) {
       embed.addFields({
         name: 'Dados insuficientes',
         value: 'Jogue mais partidas para desbloquear seu perfil completo (mínimo 5 partidas rastreadas).',
       });
       return embed;
     }

     const g = profile.global;
     embed.addFields(
       {
         name: '🏆 MMR Estimada',
         value: `${g.estimatedMmr.toFixed(0)} _(estimativa interna, não é a MMR oficial da Riot)_`,
       },
       { name: '📈 Winrate', value: `${g.winratePct.toFixed(0)}% (${g.matchesPlayed} partidas)`, inline: true },
       {
         name: '🎯 Consistência',
         value: g.consistency.hasEnoughData ? `${(g.consistency.index ?? 0).toFixed(0)}/100` : 'Dados insuficientes',
         inline: true,
       },
       { name: '📊 Tendência', value: this.trendLabel(g.trend.classification), inline: true },
     );

     if (profile.byChampion.length > 0) {
       embed.addFields({
         name: '🧙 Top Campeões',
         value: profile.byChampion.slice(0, 3).map((p) => `${p.label}: ${p.winratePct.toFixed(0)}% WR (${p.matchesPlayed}j)`).join('\n'),
       });
     }

     if (profile.byLane.length > 0) {
       embed.addFields({
         name: '🛣 Top Lanes',
         value: profile.byLane.slice(0, 3).map((p) => `${p.label}: ${p.winratePct.toFixed(0)}% WR (${p.matchesPlayed}j)`).join('\n'),
       });
     }

     return embed;
   }

   private trendLabel(trend: PerformanceTrend): string {
     switch (trend) {
       case 'subindo':
         return '📈 Subindo';
       case 'caindo':
         return '📉 Caindo';
       case 'estavel':
         return '➡️ Estável';
       case 'oscilando':
         return '〰️ Oscilando';
       case 'dados_insuficientes':
         return 'Dados insuficientes';
     }
   }
   ```
2. `PerfilCommand` — injeta `ProfileService`, chama depois de confirmar que existe
   conta vinculada:
   ```ts
   @Injectable()
   export class PerfilCommand implements SlashCommand {
     constructor(
       private readonly accountLinking: AccountLinkingService,
       private readonly profileService: ProfileService,
       private readonly embeds: EmbedFactory,
     ) {}

     readonly definition = new SlashCommandBuilder()
       .setName('perfil')
       .setDescription('Mostra sua conta Riot vinculada e seu perfil de desempenho')
       .toJSON();

     async execute(interaction: ChatInputCommandInteraction): Promise<void> {
       const account = await this.accountLinking.getProfile(interaction.user.id);

       if (account === null) {
         await interaction.reply({
           embeds: [this.embeds.info('Nenhuma conta vinculada', 'Use /vincular para conectar sua conta Riot.')],
         });
         return;
       }

       const profile = await this.profileService.buildProfile(account.id);
       await interaction.reply({ embeds: [this.embeds.playerProfile(account, profile)] });
     }
   }
   ```
3. `discord.module.ts`: só duas linhas mudam, o resto do arquivo (providers, exports)
   permanece idêntico. Adicionar o import:
   ```ts
   import { ProfileModule } from '../profile/profile.module';
   ```
   E trocar a linha `imports: [AccountLinkingModule, GuildConfigModule, AiCoachModule],`
   por:
   ```ts
   imports: [AccountLinkingModule, GuildConfigModule, AiCoachModule, ProfileModule],
   ```
   `PerfilCommand` já está em `providers` (inalterado) — só precisava que
   `ProfileService` ficasse disponível via import do módulo pra injeção funcionar.
4. Testes `PerfilCommand`: sem conta vinculada → responde com o embed de "sem conta"
   e **não chama** `profileService.buildProfile` (prova o early-return, não só o
   texto da resposta); com conta vinculada → chama `profileService.buildProfile`
   com o `account.id` correto e responde com o embed retornado por
   `embeds.playerProfile`.
5. Testes `EmbedFactory.playerProfile`: `hasEnoughData: false` → embed só com o
   campo de dados insuficientes (nenhum campo de MMR/winrate); perfil completo →
   confirma presença e conteúdo de cada campo (MMR com o disclaimer no texto,
   winrate, consistência com `hasEnoughData: false` mostrando "Dados insuficientes"
   em vez de um número, tendência traduzida para cada um dos 5 valores de
   `PerformanceTrend`); `byChampion`/`byLane` com mais de 3 entradas → só as 3
   primeiras (já ordenadas por `matchesPlayed`) aparecem no texto; `byChampion`/`byLane`
   vazios → os campos correspondentes não são adicionados ao embed.

**Commit:** `feat: expande /perfil com MMR Estimada, consistencia, tendencia e perfis`

**Critérios de aceite:** testes novos/atualizados verdes; suíte completa verde; lint
limpo; `nest build` ok.

---

## Task 10 — Script `verify:profile` + verificação ao vivo + README + push/CI

**Arquivos:**
- `apps/backend/scripts/verify-profile.ts` (novo)
- `apps/backend/package.json` (adicionar script `verify:profile`)
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Script (mesmo padrão de `verify-post-game-report.ts`, recebe só `riotAccountId`
   via CLI):
   ```ts
   import { NestFactory } from '@nestjs/core';
   import { AppModule } from '../src/app.module';
   import { LoggerService } from '../src/logger/logger.service';
   import { ProfileService } from '../src/profile/profile.service';

   async function main(): Promise<void> {
     const [riotAccountId] = process.argv.slice(2);
     if (riotAccountId === undefined) {
       process.stderr.write('Uso: pnpm verify:profile <riotAccountId>\n');
       process.exitCode = 1;
       return;
     }

     const app = await NestFactory.createApplicationContext(AppModule);
     const logger = app.get(LoggerService);
     const profileService = app.get(ProfileService);

     try {
       const profile = await profileService.buildProfile(riotAccountId);
       logger.info('Perfil calculado', 'VerifyProfile', { ...profile });
     } finally {
       await app.close();
     }
   }

   void main();
   ```
2. `package.json`: `"verify:profile": "ts-node scripts/verify-profile.ts"`.
3. Verificação ao vivo (eu, diretamente, não subagente): rodar `verify:profile` contra
   um `riotAccountId` real com histórico de partidas já importado (reaproveitar dado
   de verificação de fases anteriores ou reseed, conforme necessário), confirmar:
   - `hasEnoughData` bate com o número real de partidas da conta (se < 5, `false`;
     senão `true`);
   - `estimatedMmr` global é um número plausível dentro de `[0, 3000]`, não `NaN` nem
     sempre `1000` (i.e., realmente reage aos dados, não fica preso no baseline);
   - `byChampion`/`byLane`/`byQueue` refletem os campeões/lanes/filas reais da conta
     de teste, com rótulos de fila legíveis (não números crus);
   - rodar `/perfil` de verdade no Discord (com `pnpm start:dev` rodando, worker
     persistente) e confirmar visualmente que o embed mostra MMR Estimada com o
     disclaimer, winrate, consistência, tendência e os top campeões/lanes.
4. Atualizar `README.md` com seção "## Estimated MMR & Profile Engine" descrevendo o
   que foi calculado, a limitação de escopo (sem força de oponente, sem
   temporada/patch, sem comparação com servidor/amigos) e que `/perfil` agora expõe
   isso.
5. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
6. Fechar ledger em `.superpowers/sdd/progress.md` com "FASE 4B COMPLETA".

**Commit:** `docs: verify:profile + documenta Estimated MMR/Profile Engine no README`

**Critérios de aceite:** verificação ao vivo confirmada (dados reais, números
plausíveis, `/perfil` real no Discord mostrando o novo conteúdo); suíte completa
verde; lint/build limpos; CI verde após push.

---

## Contagem cumulativa de testes (autoconferida antes de despachar)

**Base:** confirmar com `npx jest` antes do Task 1 — a última contagem registrada no
ledger foi 450 unit + 33 integration/e2e (ao final da feature do botão de Coach IA);
a feature de ícone/kill-streak que veio depois pode ter adicionado mais alguns não
registrados no ledger. Tratar o número real medido como a base, não o valor abaixo.

| Task | unit novos | integration/e2e novos |
|---|---|---|
| 1 | +2 | 0 |
| 2 | +10 | 0 |
| 3 | +6 | 0 |
| 4 | +4 | 0 |
| 5 | +6 | 0 |
| 6 | +5 | 0 |
| 7 | +8 | 0 |
| 8 | +2 | 0 |
| 9 | +7 | 0 |
| 10 | 0 | 0 |

(Números "novos" são estimativas mínimas — cada implementer pode adicionar mais casos
de borda; o que importa é o total nunca *cair*.)
