# Fase 3B — Dashboard Web MVP (tema Katarina) — Design

**Data:** 2026-07-11
**Roadmap:** `docs/superpowers/plans/2026-07-02-roadmap-geral.md`, linha 3B
**Prompts cobertos:** 046–048, 161–163 (parcial — MVP)
**Depende de:** 2B ✅ (relatório pós-partida), 3A ✅ (AI Coach), 4A ✅ (engines de timeline),
4B Tasks 1–5 ✅ (histórico + engines de performance/consistência/tendência)
**Direção do usuário (verbatim):** "Dashboard Web MVP incrivelmente detalhado utilizando o
máximo que der de sua capacidade do fable 5, estilo League of Legends com animações e o
tema central vai ser a Katarina"

## Objetivo

Criar o primeiro front-end web do LoL Nexus AI: um dashboard Next.js com identidade
visual de cliente de League of Legends (linguagem Hextech) e tema central Katarina/Noxus,
consumindo os dados que o backend já calcula (relatórios, engines, coach) via uma API
REST nova e fina.

## Decisões de escopo (confirmadas com o usuário)

1. **Dev login primeiro, OAuth depois.** A tela de login lista as contas Riot vinculadas
   no banco (dev-only, sem senha); a escolhida fica em `localStorage`. Discord OAuth real
   (NextAuth) vira task de fase futura — o roadmap pede OAuth no MVP, mas o usuário optou
   por não bloquear o visual no setup manual do Developer Portal agora.
2. **3 páginas:** Home, Histórico com filtros, Detalhe da Partida.
3. **Abordagem A:** o dashboard nunca acessa o banco; consome API REST nova no backend
   NestJS existente, que compõe repositórios/services/engines já testados. Opções
   descartadas: Prisma direto no Next.js (viola Repository Pattern e duplica domínio) e
   tRPC (overkill pro MVP).

## Arquitetura

```
apps/
  backend/   NestJS 11 (existente) + novo módulo dashboard-api/  — porta 3000
  web/       Next.js 15 App Router (NOVO)                        — porta 3001
```

- `apps/web` entra no workspace pnpm existente (`apps/*` já coberto).
- Stack web: Next.js 15 (App Router), TypeScript estrito (mesmas regras: nunca `any`),
  Tailwind CSS 4, Framer Motion (animações), `next/font/google` (Cinzel + Inter).
- CORS no backend liberado para a origem do dashboard via config
  (`DASHBOARD_ORIGIN`, default `http://localhost:3001`) — `app.enableCors` no bootstrap.
- Imagens externas: `next.config.ts` com `remotePatterns` para
  `ddragon.leagueoflegends.com` (Data Dragon CDN).

## Backend — módulo `dashboard-api/`

`DashboardApiController` + `DashboardService`, compondo apenas repositórios e services
existentes (nunca Prisma direto):

| Endpoint | Fonte dos dados | Retorna |
|---|---|---|
| `GET /api/dashboard/accounts` | `RiotAccountRepository.findAllActive` | `[{ id, gameName, tagLine, region, profileIconUrl }]` — alimenta o dev login. `profileIconUrl` derivada do rawData da última partida quando disponível (mesma lógica `extractRiotIdentity` do PostGameReport), senão ícone default. |
| `GET /api/dashboard/accounts/:id/summary` | `MatchParticipantRepository.findHistoryByRiotAccountId` (4B-Task 1, limit 200) + engines 4B (`computePerformanceScore`, `computeConsistencyIndex`, `analyzeTrend`) + `RankedEntryRepository` + `PostGameReportService.buildReport` (última partida) | `{ account, winratePct, matchesPlayed, ranked: [...], performance: { avgScore, consistency, trend }, lastMatch: PostGameReportDto \| null }` |
| `GET /api/dashboard/accounts/:id/matches?queueId&result&champion&page&pageSize` | `MatchParticipantRepository.findHistoryByRiotAccountId` + filtro/paginação em memória (limite 200 já aplicado na query — filtros do MVP operam nesse recorte) | `{ items: [{ matchId, championId, championName, lane, win, kills, deaths, assists, kda, csPerMin, queueId, queueLabel, gameCreation, gameDuration }], total, page, pageSize }` |
| `GET /api/dashboard/matches/:matchId?riotAccountId=` | `PostGameReportService.buildReport` + `MatchTimelineRepository.findByMatchId` + extractors/engines 4A (curva de gold, distribuição de dano, teamfights, objetivos, fases da partida) + `CoachAdviceRepository` (só leitura de cache) | `{ report: PostGameReportDto, timeline: { goldCurve, csCurve, damageDistribution, teamfights, objectives } \| null, coachAnalysis: CoachAnalysisDto \| null }` |

Regras:
- **Timeline ausente degrada graciosamente:** partidas importadas antes da 4A não têm
  `MatchTimeline`; o campo `timeline` volta `null` e a página de detalhe esconde essas
  seções (mesmo princípio do `verify:analysis`).
- **Coach analysis é só leitura de cache:** o dashboard NUNCA dispara chamada de LLM;
  se não há `CoachAdvice` persistido para (matchId, riotAccountId), retorna `null`
  (controle de custo — geração continua acontecendo só pelo botão no Discord).
- Rótulos de fila reusam `queueLabel` (4B-Task 7 quando existir; até lá, o módulo
  dashboard carrega seu próprio mapa mínimo idêntico — o plano define qual dos dois
  conforme a ordem de execução real, sem duplicar se a 4B já tiver aterrissado).
- Validação de entrada: DTOs com validação nos query params (page ≥ 1 default 1,
  pageSize default 10 máx 50, result ∈ {win, loss}; `champion` é match
  case-insensitive por prefixo do `championName`).
- 404 claro para conta/partida inexistente; erros logados via `LoggerService`.

## Web — estrutura do `apps/web`

```
src/
  app/
    layout.tsx            tema global, fontes, partículas de fundo, transições
    login/page.tsx        dev login temático (seleção de conta)
    page.tsx              Home
    historico/page.tsx    Histórico com filtros
    partida/[matchId]/page.tsx  Detalhe da Partida
  components/
    hextech/              Frame chanfrado, divisores ornamentais, botões, scrollbar
    effects/              EmberParticles (brasas), DaggerTransition (wipe diagonal),
                          KenBurnsSplash (parallax), LoadingDagger
    stats/                AnimatedCounter, RadialGauge (Performance Score),
                          TrendBadge, WinrateRing
    charts/               GoldCurveChart, DamageDistributionBars, TeamfightStrip
                          (SVG customizado animado — sem lib de chart)
    match/                MatchCard (entrada em cascata, glow win/loss), FilterBar
  lib/
    api.ts                client tipado dos 4 endpoints (fetch + tipos espelhados)
    account-context.tsx   conta selecionada (localStorage + React context, guard p/ /login)
    ddragon.ts            URLs de splash/ícones (Katarina_0..N, champion icons, spell icons)
    format.ts             formatação (KDA, duração, datas pt-BR)
```

### Páginas

- **/login** — splash da Katarina de fundo (Ken Burns lento), cartões Hextech por conta
  vinculada, microcopy temática. Escolha grava no contexto e redireciona pra Home.
- **/ (Home)** — hero com splash em parallax + partículas; nome/Riot ID; WinrateRing e
  contadores animados (partidas, KDA médio); RadialGauge do Performance Score +
  TrendBadge + Consistência (engines 4B); card "última partida" (relatório 2B) com CTA
  pro detalhe; ranked entries em molduras Hextech.
- **/historico** — FilterBar (fila, campeão, vitória/derrota), grid de MatchCards com
  entrada em cascata (stagger), paginação. Ícones de campeão via Data Dragon.
- **/partida/[matchId]** — cabeçalho com resultado (glow dourado vitória / carmesim
  derrota), KDA/CS/gold/vision/KP, comparação histórica; GoldCurveChart animado
  (desenho progressivo da linha), DamageDistributionBars, TeamfightStrip, objetivos;
  seção Coach IA (se cacheada) em painel temático; seções de timeline ocultas com
  aviso elegante quando `timeline: null`.

### Tema visual (tokens)

- Paleta: fundo `#0A0A0F`/`#111118`, carmesim Katarina `#C8323C` (hover `#E63946`),
  dourado Hextech `#C8AA6E` (bordas/acentos), aço `#A0A7B0`, texto `#F0E6D2`
  (creme clássico do client de LoL).
- Tipografia: Cinzel (títulos, caps, espaçamento largo — Beaufort-like) + Inter (corpo).
- Linguagem Hextech: cantos chanfrados (`clip-path`), bordas 1px douradas com shimmer
  sutil, divisores ornamentais, glow radial nos hovers.
- Animações: Framer Motion para entrada/stagger/transição de rota; CSS para partículas
  e shimmer (GPU-friendly, `prefers-reduced-motion` respeitado).
- Assets: exclusivamente URLs do Data Dragon em runtime (splashes
  `champion/splash/Katarina_{n}.jpg`, ícones `champion/Katarina.png`, spells) — nenhuma
  arte copyrighted commitada no repositório.
- Copy pt-BR com microcopy temática ("afiar as lâminas" no loading, frases da Katarina
  em vazios/erros).

## Testes

- **Backend (Jest, padrão da casa):** unit tests do `DashboardService` (mocks de
  repositórios/services, cast único `unknown as X`) cobrindo: composição do summary,
  filtros+paginação do histórico (incl. página fora do range), degradação sem timeline,
  coach `null` sem cache, 404s. Controller testado nos mapeamentos de query params.
- **Web (Vitest + React Testing Library):** `lib/format`, lógica da FilterBar,
  MatchCard (estados win/loss/dados mínimos), api client (URLs corretas). Visual e
  animações são validados na verificação ao vivo com browser, não em unit test.
- **Verificação ao vivo:** subir backend + web, dev login com conta real, navegar as 3
  páginas com dados reais no browser (screenshots), conferir console sem erros.

## Fora de escopo (documentado)

- Discord OAuth real (NextAuth) — próxima iteração do dashboard.
- Deploy/hosting (roda local em dev).
- Mobile perfeito — desktop-first com fallback razoável.
- Analytics avançados/exportação/admin (fase 7A).
- Disparo de análise de IA pelo dashboard (só leitura de cache).
