# Fase 3B — Dashboard Web MVP (tema Katarina) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dashboard web Next.js com identidade visual de cliente de LoL (Hextech/Noxus,
tema Katarina), consumindo uma API REST nova no backend NestJS que compõe os
repositórios/services/engines já existentes.

**Architecture:** Backend ganha o módulo `dashboard-api/` (controller + service finos,
zero lógica de domínio nova — só composição). `apps/web` é um app Next.js 15 App Router
novo no workspace pnpm, com tema em tokens CSS, componentes visuais animados (Framer
Motion + SVG customizado) e client de API tipado. Dev login por seleção de conta
(localStorage); nenhum acesso a banco a partir do web.

**Tech Stack:** NestJS 11 (existente), Next.js 15, React 19, Tailwind CSS 4,
framer-motion, next/font (Cinzel + Inter), Vitest + @testing-library/react (web),
Jest (backend).

**Spec:** `docs/superpowers/specs/2026-07-11-fase-3b-dashboard-web-design.md` (aprovado).

## Global Constraints

- TypeScript estrito em ambos os apps; **nunca `any`** (backend E web).
- Backend: nunca `console.log` (LoggerService); nunca Prisma fora de repositórios;
  toda entrada externa validada; suíte completa sempre verde, contagem nunca cai.
- Web: componentes com uma responsabilidade; animações respeitam
  `prefers-reduced-motion`; assets de arte SÓ via URLs do Data Dragon em runtime
  (nenhuma imagem copyrighted commitada).
- Dashboard NUNCA dispara chamada de LLM (coach analysis é só leitura de cache).
- Paleta (tokens exatos): fundo `#0A0A0F`/painel `#111118`, carmesim `#C8323C`
  (hover `#E63946`), dourado Hextech `#C8AA6E`, aço `#A0A7B0`, texto `#F0E6D2`.
- Copy pt-BR.
- Portas: backend 3000, web 3001. CORS via `DASHBOARD_ORIGIN`
  (default `http://localhost:3001`).

## Model hints (para o controller do SDD)

Tasks 1–5 e 6–7 (backend/config/lib, código completo no plano): implementer haiku.
Tasks 8–14 (componentes visuais e páginas, criativos): implementer **sonnet**.
Reviewers: sonnet. Revisão final de branch: modelo mais capaz disponível.

---

## Task 1 — Backend: config `DASHBOARD_ORIGIN` + CORS

**Files:**
- Modify: `apps/backend/src/config/env.validation.ts`
- Modify: `apps/backend/src/config/app-config.service.ts`
- Modify: `apps/backend/src/config/app-config.service.spec.ts`
- Modify: `apps/backend/src/main.ts`

**Interfaces:**
- Produces: `AppConfigService.dashboardOrigin: string` (default `http://localhost:3001`).

**Passos:**
1. `env.validation.ts`: adicionar ao tipo `EnvVars` o campo `DASHBOARD_ORIGIN: string;`
   e ao schema Joi: `DASHBOARD_ORIGIN: Joi.string().uri().default('http://localhost:3001'),`.
2. `app-config.service.ts`: novo getter, mesmo padrão dos existentes:
   ```ts
   get dashboardOrigin(): string {
     return this.config.getOrThrow('DASHBOARD_ORIGIN', { infer: true });
   }
   ```
   (seguir exatamente o padrão de acesso que os getters vizinhos usam — olhar `get port()`.)
3. `main.ts`: após criar o app e antes de `listen`:
   ```ts
   app.enableCors({ origin: config.dashboardOrigin });
   ```
4. Testes no spec do config (mesmo padrão dos existentes): default aplicado quando a
   env não está setada; valor custom respeitado quando setada.

**Commit:** `feat: config DASHBOARD_ORIGIN + CORS para o dashboard`
**Aceite:** testes novos verdes; suíte completa verde; lint/build limpos.

---

## Task 2 — Backend: `profile.mapper.ts` + `queue-labels.ts` (antecipados da 4B-Task 7)

A Fase 4B está pausada nas Tasks 6–10; seu Task 7 definia estes dois arquivos e o
dashboard precisa deles agora. Implementar EXATAMENTE como o plano da 4B especifica
(`docs/superpowers/plans/2026-07-11-fase-4b-estimated-mmr-profile-engine.md`, Task 7,
passos 1–2 — código verbatim de lá, incluindo os testes descritos). Quando a 4B
retomar, o Task 7 dela encolhe para só o `profile-engine.ts`.

**Files:**
- Create: `apps/backend/src/profile/queue-labels.ts` + `queue-labels.spec.ts`
- Create: `apps/backend/src/profile/profile.mapper.ts` + `profile.mapper.spec.ts`

**Interfaces:**
- Produces: `queueLabel(queueId: number): string`;
  `toMatchHistoryEntry(row: HistoryRow): MatchHistoryEntry` onde `HistoryRow =
  Prisma.MatchParticipantGetPayload<{ include: { match: { include: { participants: true } } } }>`.

**Commit:** `feat: profile mapper e queue labels (antecipados da 4B)`
**Aceite:** testes novos verdes (mapper: teamKills só do próprio time, mapeamento campo
a campo; labels: mapa conhecido + fallback "Fila {id}"); suíte completa verde; lint limpo.

---

## Task 3 — Backend: `RankedEntryRepository.findByRiotAccountId` + DTOs + `DashboardService` (accounts/summary)

**Files:**
- Modify: `apps/backend/src/ranked-entries/ranked-entry.repository.ts` (+spec)
- Modify: `apps/backend/src/post-game-report/post-game-report.service.ts` (1 palavra: `export` em `extractRiotIdentity`)
- Create: `apps/backend/src/dashboard-api/dashboard.dto.ts`
- Create: `apps/backend/src/dashboard-api/dashboard.service.ts` + `dashboard.service.spec.ts`

**Interfaces:**
- Consumes: `RiotAccountRepository.findAllActive()/findActiveById(id)`;
  `MatchParticipantRepository.findHistoryByRiotAccountId(riotAccountId, limit)` (4B-Task 1);
  `toMatchHistoryEntry` (Task 2); `computePerformanceScore`, `computeConsistencyIndex`
  (`ConsistencyResult`), `analyzeTrend` (`TrendResult`), `average`, `computeWinrate`
  (profile/, 4B Tasks 2–5); `PostGameReportService.buildReport(matchId, riotAccountId)`;
  `extractRiotIdentity(match, puuid)` (agora exportado).
- Produces (em `dashboard.dto.ts`, consumido pelas Tasks 4–5 e espelhado no web Task 7):
  ```ts
  export interface DashboardAccountDto {
    id: string; gameName: string; tagLine: string; region: string;
    profileIconUrl: string | null;
  }
  export interface DashboardRankedDto {
    queueType: string; tier: string; rank: string; leaguePoints: number;
    wins: number; losses: number;
  }
  export interface DashboardPerformanceDto {
    avgScore: number; consistency: ConsistencyResult; trend: TrendResult;
  }
  export interface DashboardSummaryDto {
    account: DashboardAccountDto; matchesPlayed: number; winratePct: number;
    ranked: DashboardRankedDto[]; performance: DashboardPerformanceDto | null;
    lastMatch: PostGameReportDto | null;
  }
  ```
- Produces: `DashboardService.getAccounts(): Promise<DashboardAccountDto[]>`;
  `DashboardService.getSummary(riotAccountId: string): Promise<DashboardSummaryDto>`
  (lança `NotFoundException` se conta inexistente/inativa).

**Passos:**
1. `RankedEntryRepository.findByRiotAccountId(riotAccountId: string): Promise<RankedEntry[]>`
   — `findMany({ where: { riotAccountId, deletedAt: null } })`, teste unitário no padrão
   do arquivo.
2. Exportar `extractRiotIdentity` (só adicionar `export` na declaração existente).
3. `DashboardService` (injeta `RiotAccountRepository`, `MatchParticipantRepository`,
   `RankedEntryRepository`, `PostGameReportService`, `LoggerService`):
   - `getAccounts()`: `findAllActive()`; para cada conta, buscar
     `findHistoryByRiotAccountId(id, 1)`; se houver linha, `profileIconUrl =
     extractRiotIdentity(row.match, row.puuid).profileIconUrl`, senão `null`
     (try/catch por conta: falha na extração vira `null`, nunca derruba a lista).
   - `getSummary(id)`: conta via `findActiveById` (404 se null); histórico
     `findHistoryByRiotAccountId(id, 200)` → `entries = rows.map(toMatchHistoryEntry)`;
     `matchesPlayed = entries.length`; `winratePct = computeWinrate(entries)`;
     se `entries.length === 0`: `performance: null, lastMatch: null`;
     senão: scores cronológicos (`[...entries].reverse().map(computePerformanceScore)`),
     `performance = { avgScore: average(scores), consistency: computeConsistencyIndex(entries), trend: analyzeTrend(scores) }`;
     `lastMatch = await postGameReport.buildReport(rows[0].matchId, id)` em try/catch
     próprio (falha → `null` + `logger.warn`, resto do summary sobrevive);
     `ranked` via repositório novo.
4. Testes (mocks literais + `unknown as X`): accounts com e sem histórico (icon null);
   summary 404; summary vazio (0 partidas → performance/lastMatch null, winrate 0);
   summary com histórico (fixtures de 5+ entries — winrate e matchesPlayed exatos,
   performance presente, ordem cronológica passada ao trend: fixture com scores
   crescentes no tempo deve dar delta positivo);
   falha do buildReport não derruba o summary.

**Commit:** `feat: DashboardService (accounts + summary) + RankedEntryRepository.findByRiotAccountId`
**Aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 4 — Backend: `DashboardService` (matches com filtros + detail com timeline/coach)

**Files:**
- Modify: `apps/backend/src/dashboard-api/dashboard.dto.ts`
- Modify: `apps/backend/src/dashboard-api/dashboard.service.ts` + spec

**Interfaces:**
- Consumes: Task 3 + `MatchRepository.findById`, `MatchTimelineRepository.findByMatchId`,
  `MatchParticipantRepository.findByMatchId`, `CoachAdviceRepository.findByMatchAndAccount(matchId, riotAccountId)`,
  engines 4A: `extractParticipantStats`, `extractTeamObjectives`, `extractFrames`,
  `participantIdForPuuid`, `buildGoldCurve`, `buildCsCurve`, `computeDamageDistribution`,
  `detectTeamfights`, `summarizeTeamObjectives`, `hasSoul` (imports de
  `../analysis-engines/...`), tipos `RiotMatchDto`/`RiotMatchTimelineDto`,
  `computeKda`/`computeCsPerMin` (statistics-engine), `queueLabel` (Task 2).
- Produces (DTOs novos):
  ```ts
  export interface DashboardMatchItemDto {
    matchId: string; championId: number; championName: string; lane: string;
    win: boolean; kills: number; deaths: number; assists: number; kda: number;
    csPerMin: number; queueId: number; queueLabel: string;
    gameCreation: string; // ISO
    gameDurationSeconds: number;
  }
  export interface DashboardMatchesPageDto {
    items: DashboardMatchItemDto[]; total: number; page: number; pageSize: number;
  }
  export interface DashboardTeamfightDto {
    startTimestamp: number; endTimestamp: number; kills: number;
    participated: boolean; killsByTeam: Record<number, number>;
  }
  export interface DashboardTimelineDto {
    goldCurve: GoldCurvePoint[];
    csCurve: Array<{ timestamp: number; cs: number }>;
    damageDistribution: DamageDistribution;
    teamfights: DashboardTeamfightDto[];
    objectives: { dragons: number; barons: number; heralds: number; towers: number; inhibitors: number; soul: boolean };
  }
  export interface DashboardMatchDetailDto {
    report: PostGameReportDto;
    gameCreation: string; // ISO, de match.gameCreation (matchRepository.findById)
    gameDurationSeconds: number; // de match.gameDuration
    queueLabel: string; // queueLabel(match.queueId)
    timeline: DashboardTimelineDto | null;
    coachAnalysis: { summary: string; mistakes: string[]; strengths: string[]; nextSteps: string[] } | null;
  }
  export interface MatchesFilter {
    queueId?: number; result?: 'win' | 'loss'; champion?: string;
    page: number; pageSize: number;
  }
  ```
- Produces: `getMatches(riotAccountId: string, filter: MatchesFilter): Promise<DashboardMatchesPageDto>`;
  `getMatchDetail(matchId: string, riotAccountId: string): Promise<DashboardMatchDetailDto>`.

**Passos:**
1. `getMatches`: conta 404 como no summary; `findHistoryByRiotAccountId(id, 200)` →
   `toMatchHistoryEntry` → aplicar filtros em memória: `queueId` igual; `result`
   (`win`→true, `loss`→false); `champion` prefixo case-insensitive de `championName`;
   `total = filtrados.length`; página = slice(`(page-1)*pageSize`, `page*pageSize`)
   (fora do range → items vazio, total correto); item: `kda = computeKda(...)`,
   `csPerMin = computeCsPerMin(cs, gameDuration)`, `queueLabel = queueLabel(queueId)`,
   `gameCreation` ISO (`.toISOString()`).
2. `getMatchDetail`:
   - `report = await postGameReport.buildReport(matchId, riotAccountId)` (deixa
     propagar erro → controller vira 404 se partida/participante não existem);
   - `match = await matchRepository.findById(matchId)` (não-null aqui, o buildReport já
     validou) → campos raiz: `gameCreation: match.gameCreation.toISOString()`,
     `gameDurationSeconds: match.gameDuration`, `queueLabel: queueLabel(match.queueId)`;
   - `puuid` e `teamId` do jogador via `matchParticipants.findByMatchId(matchId)`
     (achar por `riotAccountId`);
   - timeline: `matchTimeline.findByMatchId(matchId)`; se null → `timeline: null`;
     senão compor em try/catch (falha de parsing → `timeline: null` + `logger.warn`,
     nunca 500):
     ```ts
     const rawMatch = match.rawData as unknown as RiotMatchDto; // match via matchRepository.findById
     const rawTl = tl.rawData as unknown as RiotMatchTimelineDto;
     const frames = extractFrames(rawTl);
     const pid = participantIdForPuuid(rawTl, puuid);
     const timestamps = frames.map((f) => f.timestamp);
     const playerFrames = frames
       .map((f) => f.participantFrames.find((pf) => pf.participantId === pid))
       .filter((pf): pf is TimelineParticipantFrame => pf !== undefined);
     const goldCurve = buildGoldCurve(playerFrames, timestamps);
     const csCurve = buildCsCurve(playerFrames, timestamps);
     const stats = extractParticipantStats(rawMatch, puuid);
     const damageDistribution = computeDamageDistribution(stats);
     const kills = frames.flatMap((f) => f.events)
       .filter((e): e is Extract<TimelineEvent, { type: 'CHAMPION_KILL' }> => e.type === 'CHAMPION_KILL');
     const pidToTeam = new Map(rawTl.metadata.participants.map((p, i) => {
       const part = rawMatch.info.participants.find((rp) => rp.puuid === p);
       return [i + 1, (part?.teamId as number | undefined) ?? 0] as const;
     }));
     const teamfights = detectTeamfights(kills, pidToTeam).map((f) => ({
       startTimestamp: f.startTimestamp, endTimestamp: f.endTimestamp, kills: f.kills,
       participated: f.participantIds.has(pid), killsByTeam: f.killsByTeam,
     }));
     const obj = extractTeamObjectives(rawMatch, teamId);
     const objectives = { ...summarizeTeamObjectives(obj), soul: hasSoul(obj) };
     ```
     (ajustar nomes de campos do retorno de `summarizeTeamObjectives` — dragons/barons/
     heralds/towers/inhibitors — conforme o tipo real exportado pela 4A.)
   - coach: `coachAdvice.findByMatchAndAccount(matchId, riotAccountId)`; se null →
     `null`; senão mapear `advice.analysis as unknown as { mistakes?: string[]; strengths?: string[]; nextSteps?: string[] }`
     com fallback `?? []` em cada lista e `summary: advice.summary`.
3. Testes: filtros (cada um isolado + combinados), paginação (página 2 correta, fora do
   range vazio com total certo), pageSize respeitado; detail sem timeline → null;
   detail com timeline fixture mínima (2 frames, 1 kill) → curvas com pontos, teamfights
   consistentes, objectives com soul true/false; timeline com rawData corrompido →
   `timeline: null` sem lançar; coach cacheado presente/ausente; analysis Json sem uma
   das listas → `[]`.

**Commit:** `feat: DashboardService (historico filtrado + detalhe com timeline e coach)`
**Aceite:** testes novos verdes; suíte completa verde; lint limpo.

---

## Task 5 — Backend: `DashboardApiController` + `DashboardApiModule` + wire

**Files:**
- Create: `apps/backend/src/dashboard-api/dashboard-api.controller.ts` + spec
- Create: `apps/backend/src/dashboard-api/dashboard-api.module.ts`
- Modify: `apps/backend/src/app.module.ts` (importa `DashboardApiModule`)

**Interfaces:**
- Consumes: `DashboardService` (Tasks 3–4).
- Produces (rotas): `GET /api/dashboard/accounts`;
  `GET /api/dashboard/accounts/:id/summary`;
  `GET /api/dashboard/accounts/:id/matches?queueId&result&champion&page&pageSize`;
  `GET /api/dashboard/matches/:matchId?riotAccountId=`.

**Passos:**
1. Controller `@Controller('api/dashboard')`, métodos finos que só validam/normalizam
   query e delegam:
   - `page`: int ≥ 1, default 1; `pageSize`: int 1–50, default 10 (fora → clamp);
   - `result`: se presente e ∉ {win, loss} → `BadRequestException`;
   - `queueId`: se presente e não-numérico → `BadRequestException`;
   - `riotAccountId` obrigatório no detail (ausente → `BadRequestException`).
2. Module: imports `RiotAccountsModule`, `MatchParticipantsModule`, `MatchesModule`,
   `MatchTimelineModule`, módulo do RankedEntryRepository, `PostGameReportModule`,
   módulo do CoachAdviceRepository; providers `[DashboardService]`; controllers
   `[DashboardApiController]`. (Conferir os nomes reais dos módulos existentes no src/
   antes de importar — todos já existem.)
3. `app.module.ts`: adicionar `DashboardApiModule` aos imports.
4. Testes do controller (service mockado): normalização de page/pageSize (inválido →
   default/clamp), 400 para result inválido, 400 sem riotAccountId no detail,
   delegação com args exatos.

**Commit:** `feat: DashboardApiController + module (API REST do dashboard)`
**Aceite:** testes novos verdes; suíte completa verde; lint/build limpos (o e2e de
health existente valida o grafo de DI com o módulo novo).

---

## Task 6 — Web: scaffold `apps/web` + tema global

**Files (todos Create, em `apps/web/`):**
- `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`,
  `vitest.config.ts`, `vitest.setup.ts`, `.gitignore`
- `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx` (placeholder mínimo
  substituído no Task 12)
- `src/lib/format.ts` + `src/lib/format.spec.ts`

**Passos:**
1. `package.json` (name `@lol-nexus/web`): deps `next@^15`, `react@^19`, `react-dom@^19`,
   `framer-motion@^11`; devDeps `typescript`, `@types/react`, `@types/react-dom`,
   `tailwindcss@^4`, `@tailwindcss/postcss@^4`, `vitest`, `@vitejs/plugin-react`,
   `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`,
   `@testing-library/user-event`, `eslint`, `eslint-config-next`. Scripts:
   `dev` (`next dev -p 3001`), `build`, `start` (`next start -p 3001`), `lint`,
   `test` (`vitest run`). Rodar `pnpm install` na raiz (workspace `apps/*` já cobre).
2. `next.config.ts`: `images.remotePatterns` para
   `{ protocol: 'https', hostname: 'ddragon.leagueoflegends.com' }`.
3. `tsconfig.json` estrito (`strict: true`, `noUncheckedIndexedAccess: true`, paths
   `@/* -> src/*`), padrão Next 15.
4. `globals.css`: `@import 'tailwindcss';` + `@theme` do Tailwind 4 com os tokens do
   spec (exatos):
   ```css
   @theme {
     --color-abyss: #0A0A0F;
     --color-panel: #111118;
     --color-blood: #C8323C;
     --color-blood-bright: #E63946;
     --color-hextech-gold: #C8AA6E;
     --color-steel: #A0A7B0;
     --color-parchment: #F0E6D2;
     --font-display: var(--font-cinzel);
     --font-body: var(--font-inter);
   }
   ```
   Mais: fundo global `--color-abyss` com vinheta radial sutil; scrollbar customizada
   (track escuro, thumb dourado); keyframes `ember-rise` (translateY+opacity, usado no
   Task 8) e `shimmer` (background-position em gradiente dourado); classe utilitária
   `.clip-hex` = `clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)`
   (chanfro Hextech de 2 cantos opostos); `@media (prefers-reduced-motion: reduce)`
   desligando keyframes decorativos.
5. `layout.tsx`: `next/font/google` Cinzel (`variable: '--font-cinzel'`) + Inter
   (`--font-inter`), `<html lang="pt-BR">`, metadata title "LoL Nexus AI", body com as
   classes de fundo/texto.
6. `vitest.config.ts` (plugin react, environment jsdom, setupFiles `vitest.setup.ts`
   com `@testing-library/jest-dom/vitest`, alias `@`).
7. `src/lib/format.ts` + testes (Vitest, primeiro teste do app):
   ```ts
   export function formatKda(kills: number, deaths: number, assists: number): string; // "5/2/9"
   export function formatDuration(seconds: number): string; // "32:07"
   export function formatRelativeDate(iso: string, now?: Date): string; // "hoje", "ontem", "há 3 dias", senão dd/mm/aaaa
   export function formatPct(value: number): string; // 57.345 -> "57%"
   ```
   Testes: cada função com 2–3 casos incluindo bordas (0s, 1h+, hoje/ontem/limite).
8. `page.tsx` placeholder: só um `<main>` com o título em Cinzel (prova as fontes/tokens).
9. Conferir `pnpm --filter @lol-nexus/web build`, `test`, `lint` verdes localmente.

**Commit:** `feat: scaffold apps/web (Next 15 + Tailwind 4 + tema Hextech) e lib/format`
**Aceite:** build/lint/test do web verdes; backend intacto (suíte verde).

---

## Task 7 — Web: `lib/ddragon.ts`, `lib/api.ts`, `account-context.tsx`

**Files (Create em `apps/web/src/`):**
- `lib/ddragon.ts` + `lib/ddragon.spec.ts`
- `lib/api-types.ts` (tipos espelhados do `dashboard.dto.ts` do backend)
- `lib/api.ts` + `lib/api.spec.ts`
- `lib/account-context.tsx` + `lib/account-context.spec.tsx`

**Interfaces:**
- Produces:
  ```ts
  // ddragon.ts — DDRAGON_VERSION: constante única pinada (ex.: '15.13.1'), documentada
  export function championIconUrl(championName: string): string;   // /cdn/{V}/img/champion/{name}.png
  export function katarinaSplashUrl(skin: number): string;         // /cdn/img/champion/splash/Katarina_{skin}.jpg (sem versão)
  export function profileIconFallbackUrl(): string;                // /cdn/{V}/img/profileicon/29.png
  // api.ts — API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'
  export async function fetchAccounts(): Promise<DashboardAccountDto[]>;
  export async function fetchSummary(accountId: string): Promise<DashboardSummaryDto>;
  export async function fetchMatches(accountId: string, params: MatchesQuery): Promise<DashboardMatchesPageDto>;
  export async function fetchMatchDetail(matchId: string, accountId: string): Promise<DashboardMatchDetailDto>;
  export class ApiError extends Error { constructor(readonly status: number, message: string) }
  export interface MatchesQuery { queueId?: number; result?: 'win' | 'loss'; champion?: string; page?: number; pageSize?: number }
  // account-context.tsx
  export function AccountProvider({ children }: { children: ReactNode }): JSX.Element;
  export function useAccount(): { account: StoredAccount | null; hydrated: boolean; select(a: StoredAccount): void; clear(): void };
  export interface StoredAccount { id: string; gameName: string; tagLine: string; region: string }
  // + componente RequireAccount: redireciona pra /login (useRouter) quando hydrated && account === null
  ```
  Chave do localStorage: `nexus.account`.

**Passos:** implementar + testes: ddragon (URLs exatas por comparação de string); api
(mock de `fetch` global — URL montada com query params corretos e omissão dos
undefined, erro HTTP status ≠ 2xx lança `ApiError` com status); account-context
(select persiste no localStorage, clear remove, hidratação lê valor pré-existente).

**Commit:** `feat: web lib (ddragon, api client tipado, account context)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 8 — Web: primitivos Hextech + efeitos (o kit visual)

**Files (Create em `apps/web/src/components/`):**
- `hextech/hextech-frame.tsx`, `hextech/hextech-button.tsx`, `hextech/ornate-divider.tsx`
- `effects/ember-particles.tsx`, `effects/ken-burns-splash.tsx`,
  `effects/loading-dagger.tsx`, `effects/page-transition.tsx`
- `components/__tests__/hextech.spec.tsx` (render smoke + props)

**Interfaces (props exatas — consumidas pelas Tasks 11–14):**
```ts
HextechFrame: { children: ReactNode; tone?: 'gold' | 'blood' | 'steel'; glow?: boolean; className?: string }  // default tone 'gold'
HextechButton: { children: ReactNode; onClick?: () => void; href?: string; tone?: 'gold' | 'blood'; disabled?: boolean }
OrnateDivider: { label?: string }  // linha dourada com losango central e label opcional em Cinzel caps
EmberParticles: { density?: number; className?: string }  // default 24; brasas carmesim subindo (keyframe ember-rise); posições/delays determinísticos por índice — SEM Math.random no render (SSR-safe)
KenBurnsSplash: { src: string; alt: string; focusY?: string; overlay?: boolean }  // next/image fill + zoom lento scale 1.05→1.12, overlay gradiente pro texto
LoadingDagger: { label?: string }  // default 'Afiando as lâminas...'; adaga SVG inline própria (~6 paths: lâmina, guarda, cabo) girando com motion, label em Cinzel
PageTransition: { children: ReactNode }  // AnimatePresence: entrada com clip-path diagonal (corte de adaga) ~400ms + fade
```

**Diretrizes de implementação (criativas — implementer sonnet):**
- `HextechFrame`: painel `--color-panel` com `.clip-hex`, borda 1px na cor do tone
  (gold `--color-hextech-gold`, blood `--color-blood`, steel `--color-steel`), detalhe
  de canto (pseudo-elemento triangular dourado no chanfro), `glow` = box-shadow da cor
  do tone no hover (transição 200ms). É O contêiner padrão de todo card do dashboard.
- `EmberParticles`: N spans absolutos com `animation: ember-rise Xs linear infinite`,
  tamanho 2–5px, cores entre `--color-blood` e `--color-blood-bright`, left/delay/dur
  derivados do índice (ex.: `(i * 37) % 100`) para SSR determinístico.
- Todos client components (`'use client'`) exceto OrnateDivider (server ok).
- `prefers-reduced-motion`: EmberParticles estático (opacity fixa), KenBurns e
  PageTransition viram fade simples.
- Testes: render smoke de cada um; tone aplicando classe/cor esperada; EmberParticles
  renderiza exatamente `density` spans; LoadingDagger label default e custom.

**Commit:** `feat: kit visual Hextech (frames, botoes, particulas, transicoes)`
**Aceite:** testes web verdes; lint/build verdes; zero `Math.random` em render.

---

## Task 9 — Web: componentes de stats animados

**Files (Create em `apps/web/src/components/stats/`):**
- `animated-counter.tsx`, `winrate-ring.tsx`, `radial-gauge.tsx`, `trend-badge.tsx`
- `__tests__/stats.spec.tsx`

**Interfaces:**
```ts
AnimatedCounter: { value: number; decimals?: number; suffix?: string; durationMs?: number }  // defaults 0 / '' / 1200; conta de 0 até value (useMotionValue/animate), tabular-nums
WinrateRing: { winratePct: number; matches: number; size?: number }  // default 140; anel SVG: trilha aço escura, arco dourado→carmesim proporcional, stroke-dasharray animado; centro: pct (AnimatedCounter) + "X partidas"
RadialGauge: { value: number; max?: number; label: string; size?: number }  // defaults 100 / 160; gauge 3/4 de círculo estilo medidor Hextech, cor interpola aço→dourado→carmesim conforme valor
TrendBadge: { classification: 'subindo' | 'caindo' | 'estavel' | 'oscilando' | 'dados_insuficientes'; delta: number }  // pill Hextech: ↑ dourada / ↓ carmesim / → aço / 〰 aço; texto pt-BR ("Subindo" etc.); title com delta
```

**Diretrizes:** SVG inline; animação de arco via `stroke-dashoffset` com framer-motion
(spring suave, dispara ao entrar na viewport — `whileInView`, `once: true`);
`prefers-reduced-motion` → valores finais direto. Testes: valores/labels renderizados,
5 classificações do TrendBadge mapeando texto certo, counter respeita decimals/suffix.

**Commit:** `feat: stats animados (counter, winrate ring, radial gauge, trend badge)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 10 — Web: charts SVG customizados

**Files (Create em `apps/web/src/components/charts/`):**
- `gold-curve-chart.tsx`, `damage-distribution-bars.tsx`, `teamfight-strip.tsx`
- `__tests__/charts.spec.tsx`

**Interfaces:**
```ts
GoldCurveChart: { curve: Array<{ timestamp: number; totalGold: number }>; height?: number }  // default 220
// área+linha SVG: eixo X em minutos (mm), eixo Y compacto (k), linha dourada com
// desenho progressivo (motion path pathLength 0→1, ~1.2s), área com gradiente
// dourado→transparente; power spikes (delta >= 1500 entre pontos consecutivos)
// marcados com losango carmesim + <title> nativo
DamageDistributionBars: { distribution: { physical: number; magic: number; true: number } }
// 3 barras horizontais (Físico carmesim, Mágico #7FB3D5, Verdadeiro parchment),
// largura animada 0→pct com stagger, pct à direita
TeamfightStrip: { teamfights: DashboardTeamfightDto[]; gameDurationSeconds: number }
// faixa horizontal (timeline da partida): cada teamfight = losango na posição
// startTimestamp/duração; dourado se participated, aço se não; <title> "X abates · mm:ss";
// vazio → "Nenhuma teamfight detectada"
```

**Diretrizes:** tudo SVG puro + framer-motion, sem lib de chart; escalas/paths em
helpers puros exportados do próprio arquivo (`buildGoldPath(curve, width, height): string`,
`detectSpikes(curve): number[]`, `teamfightX(ts, durationMs, width): number`) para teste
sem render. Testes: helpers com fixtures numéricas exatas; curva vazia não quebra
(estado vazio elegante); spikes nos pontos certos; barras com pcts corretos.

**Commit:** `feat: charts SVG (curva de gold, distribuicao de dano, teamfights)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 11 — Web: página `/login` (dev login temático)

**Files:**
- Create: `apps/web/src/app/login/page.tsx` (+ `login-client.tsx` para a parte client)
- Test: `apps/web/src/app/login/__tests__/login.spec.tsx`

**Consumes:** `fetchAccounts`, `useAccount`, `KenBurnsSplash` + `katarinaSplashUrl(0)`,
`HextechFrame`, `HextechButton`, `EmberParticles`, `LoadingDagger`, `OrnateDivider`.

**Layout:** tela cheia com splash Katarina_0 (KenBurns + overlay), EmberParticles por
cima, centro: título "LOL NEXUS AI" (Cinzel, tracking largo, dourado) + subtítulo
temático ("Escolha sua lâmina."), lista de contas em HextechFrames clicáveis
(gameName#tagLine + região + ícone de invocador quando `profileIconUrl`), hover glow
carmesim. Clique → `select(account)` → `router.push('/')`. Estados: loading
(LoadingDagger), erro de API (frame blood com botão "Tentar novamente"), lista vazia
(mensagem orientando /vincular no Discord).

**Testes (RTL, api mockada):** contas renderizadas; clique seleciona e navega (mock de
`next/navigation`); estado vazio; estado erro com retry re-chamando fetch.

**Commit:** `feat: pagina de login dev tematica (selecao de conta)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 12 — Web: Home (`/`)

**Files:**
- Modify: `apps/web/src/app/page.tsx` (substitui placeholder; compõe client component)
- Create: `apps/web/src/app/home-client.tsx`
- Test: `apps/web/src/app/__tests__/home.spec.tsx`

**Consumes:** `fetchSummary`, `useAccount`/`RequireAccount`, `PageTransition`,
`KenBurnsSplash` (`katarinaSplashUrl(1)`), `HextechFrame`, `OrnateDivider`,
`WinrateRing`, `RadialGauge`, `TrendBadge`, `AnimatedCounter`, `HextechButton`,
`championIconUrl`, format.

**Layout (desktop-first, container ~1200px):**
1. **Hero** (~380px): splash parallax + embers; à esquerda `gameName#tagLine` (Cinzel
   48px) + região + botão discreto "Trocar conta" (clear→/login); à direita WinrateRing
   (winratePct, matchesPlayed).
2. **Fila de stats**: 3 HextechFrames — Partidas (AnimatedCounter de matchesPlayed);
   Performance (RadialGauge de `performance.avgScore` + TrendBadge de
   `performance.trend`); Consistência (RadialGauge de `consistency.index` quando
   `hasEnoughData`, senão "Dados insuficientes" em aço). `performance null` → frames
   com estado vazio temático.
3. **Última partida**: HextechFrame largo (tone gold vitória / blood derrota) com dados
   do `lastMatch` (PostGameReportDto): campeão + ícone, KDA, CS/min, gold/min, vision,
   KP, kill streak; CTA HextechButton "Ver detalhes" → `/partida/{matchId}`.
   `lastMatch null` → estado vazio.
4. **Ranked**: um frame por entrada (queueType traduzido, tier/rank/LP, W-L).
Nav global simples no topo (Home / Histórico, Cinzel caps) — criar
`src/components/nav.tsx` aqui.
Loading: LoadingDagger centrado. Erro: frame blood com retry.

**Testes:** render com summary completo (números certos), `performance null`,
`lastMatch null`, erro→retry.

**Commit:** `feat: home do dashboard (hero Katarina, stats animados, ultima partida, ranked)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 13 — Web: Histórico (`/historico`)

**Files:**
- Create: `apps/web/src/app/historico/page.tsx` + `historico-client.tsx`
- Create: `apps/web/src/components/match/match-card.tsx`, `match/filter-bar.tsx`
- Test: `apps/web/src/app/historico/__tests__/historico.spec.tsx`

**Consumes:** `fetchMatches`, `useAccount`, kit visual, `championIconUrl`, format;
`queueLabel` já vem pronto do backend em cada item.

**Interfaces:**
```ts
MatchCard: { match: DashboardMatchItemDto }  // Link p/ /partida/{matchId}
FilterBar: { value: { queueId?: number; result?: 'win' | 'loss'; champion?: string }; onChange(v: FilterBar['value']): void }
```

**Layout:** título + OrnateDivider; FilterBar (select de fila — 420/440/450/400/1750
com labels, opção "Todas"; toggle Vitória/Derrota/Todas com tones; input de campeão com
debounce 300ms); grid de MatchCards com stagger (delay `i*0.05`): borda esquerda 3px
dourada (vitória) ou carmesim (derrota), ícone do campeão circular com anel do tone,
KDA formatado + kda numérico, CS/min, fila, `formatRelativeDate(gameCreation)`,
duração; hover: glow + translate sutil. Paginação Hextech (‹ 1 2 3 ›) quando
`total > pageSize`. Estado vazio temático ("Nenhuma vítima encontrada.").

**Testes:** cards renderizados de fixture; mudança de filtro re-chama API com params
certos; paginação chama page 2; estado vazio.

**Commit:** `feat: historico com filtros, match cards animados e paginacao`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 14 — Web: Detalhe da Partida (`/partida/[matchId]`)

**Files:**
- Create: `apps/web/src/app/partida/[matchId]/page.tsx` + `partida-client.tsx`
- Test: `apps/web/src/app/partida/__tests__/partida.spec.tsx`

**Consumes:** `fetchMatchDetail`, `useAccount`, kit visual completo, charts (Task 10),
stats (Task 9), format, `katarinaSplashUrl(2)`.

**Layout:**
1. **Header de resultado**: faixa full-width com glow dourado (vitória) ou carmesim
   (derrota), "VITÓRIA"/"DERROTA" em Cinzel gigante, campeão + ícone + duração + data;
   fundo splash desfocada + embers.
2. **Grid de stats**: KDA, CS/min, Gold/min, Vision, KP, Kill Streak — HextechFrames
   com AnimatedCounter; quando `report.comparison` não-null, setas ↑↓→ com as médias
   históricas (mesma semântica do embed do Discord).
3. **Seção Timeline** (só se `timeline !== null`): OrnateDivider "LINHA DO TEMPO";
   GoldCurveChart(goldCurve); lado a lado DamageDistributionBars + objetivos (dragões/
   barões/arautos/torres/inibidores com contadores e selo "ALMA" dourado se soul);
   TeamfightStrip(teamfights, gameDurationSeconds do report? — usar
   `gameDurationSeconds` vindo do detail; conferir shape). Se `timeline === null`:
   frame steel discreto "Timeline indisponível para esta partida (importada antes do
   sistema de timeline)".
4. **Coach IA** (só se `coachAnalysis !== null`): HextechFrame tone blood, header
   "🧠 ANÁLISE DO COACH"; summary em destaque; 3 colunas — Erros (carmesim), Acertos
   (dourado), Próximos passos (aço). Ausente → frame discreto "Gere a análise pelo
   botão no Discord".
Breadcrumb HextechButton "← Histórico" no topo.

Nota de shape: `PostGameReportDto` não carrega duração/data — o Task 4 já inclui
`gameCreation`, `gameDurationSeconds` e `queueLabel` na raiz do
`DashboardMatchDetailDto`; usar esses campos no header e no TeamfightStrip.

**Testes:** render completo com fixture cheia (curva, coach, comparação); `timeline
null` esconde seção e mostra aviso; `coachAnalysis null` idem; derrota usa tone blood.

**Commit:** `feat: pagina de detalhe da partida (timeline, charts, coach IA)`
**Aceite:** testes web verdes; lint/build verdes.

---

## Task 15 — CI + README + verificação ao vivo + push

**Files:**
- Modify: `.github/workflows/ci.yml` (adicionar steps do web após os do backend:
  `pnpm --filter @lol-nexus/web lint`, `... test`, `... build`)
- Modify: `README.md` (seção "## Dashboard Web" — stack, como rodar
  `pnpm --filter @lol-nexus/web dev`, dev login, tema, endpoints, OAuth fora de escopo)
- Create/Modify: `.claude/launch.json` (configs backend + web para preview)
- Ledger: `.superpowers/sdd/progress.md`

**Passos:**
1. CI atualizado; suítes completas dos DOIS apps verdes localmente.
2. **Verificação ao vivo (controller, não subagente):** subir backend real
   (`pnpm start:dev`) + web (`pnpm --filter @lol-nexus/web dev`); no browser: fluxo
   completo com conta real (login → home → histórico → filtros → detalhe com e sem
   timeline); screenshots; console do browser sem erros; API com dados reais.
3. README + ledger ("FASE 3B COMPLETA" com o que ficou de fora).
4. Commit final; `git push origin main` **somente com confirmação explícita do
   usuário**; acompanhar CI até verde.

**Commit:** `docs: dashboard web no README + CI dos dois apps`
**Aceite:** verificação ao vivo confirmada com dados reais; CI verde pós-push.

---

## Contagem de testes

Base backend: 482 unit + 33 int/e2e (medir de novo antes do Task 1 — o número real
medido manda). Web começa em 0; o total combinado nunca cai.

| Task | backend novos | web novos |
|---|---|---|
| 1 | +2 | — |
| 2 | +6 | — |
| 3 | +7 | — |
| 4 | +10 | — |
| 5 | +5 | — |
| 6 | — | +8 |
| 7 | — | +9 |
| 8 | — | +8 |
| 9 | — | +7 |
| 10 | — | +8 |
| 11 | — | +4 |
| 12 | — | +4 |
| 13 | — | +4 |
| 14 | — | +4 |
| 15 | 0 | 0 |
