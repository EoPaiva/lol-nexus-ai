# LoL Nexus AI — Roadmap Geral de Implementação

**Data:** 2026-07-02
**Fonte:** `docs/` (Product Vision + prompts 000–180)

Este documento divide o roteiro de 180 prompts em **sub-planos executáveis**, cada um
produzindo software funcional e testável por conta própria. Cada sub-plano vira um
arquivo próprio em `docs/superpowers/plans/` quando chegar sua vez — planos detalhados
demais escritos cedo demais apodrecem.

---

## Princípio de priorização

O objetivo de curto prazo da Product Vision define o MVP:

> Bot funcional · Sincronização automática · Análise pós-partida · Dashboard inicial · IA Coach básico

Tudo que não serve ao MVP (gamificação, clãs, torneios, battle pass, loja, BI) fica
para depois, mesmo que exista prompt para isso.

---

## Sub-planos

| # | Plano | Escopo | Prompts cobertos | Depende de |
|---|-------|--------|------------------|------------|
| 1A | **Fundação** ✅ *detalhado em `2026-07-02-fase-1a-fundacao.md`* | Monorepo, NestJS, Docker (Postgres+Redis), ConfigService, LoggerService, Prisma núcleo, Repository Pattern, health check, CI | 010–013, 021–023 (parcial) | — |
| 1B | **Bot Discord base** | Gateway discord.js, registro de slash commands, interaction handler, EmbedFactory v1, comando `/ping` | 014, 043–045 (parcial), 127–128 (parcial) | 1A |
| 1C | **Riot Gateway** | Cliente Riot API com rate limiter, retry/backoff, cache Redis, region router, circuit breaker. Nenhum outro módulo acessa a Riot API diretamente | 015, 029 | 1A |
| 1D | **Vinculação de conta** | `/vincular` → Riot ID → PUUID → persistência → perfil; `/perfil` básico | 016, 028 | 1B, 1C |
| 2A | **Sincronização de partidas** | Filas BullMQ (riot-sync, match-import), scheduler com cooldown, match discovery sem duplicatas, importer (match + ranked) | 017, 018, 025, 027, 030, 031 | 1D |
| 2B | **Statistics Engine + relatório pós-partida** | KDA, CS/min, gold/min, vision, KP, comparação histórica; embed de relatório pós-partida no Discord; notificação automática | 019, 033, 042, 054 (parcial) | 2A |
| 3A | **AI Coach v1** | Prompt Builder, Context Builder, integração LLM (Claude API), análise explicativa da partida, memória curta de conselhos | 020, 038–040, 122, 124 | 2B |
| 3B | **Dashboard Web MVP** | Next.js: login Discord OAuth, home com resumo/última partida/winrate, histórico com filtros | 046–048, 161–163 | 2B |
| 4A | **Timeline & engines de análise** | Timeline import, objective/vision/damage/gold/farm engines, lane analyzer | 032, 073–079 | 2B |
| 4B | **Estimated MMR + perfis** | Algoritmo de MMR estimado documentado, Profile Engine, consistency/trend/performance score | 034, 081, 086–088 | 4A |
| 4C | **Knowledge & Patch Engine** | Data Dragon (campeões, itens, runas, feitiços, filas), versionamento por patch | 036, 037, 068–072 | 1A |
| 5A | **Coach avançado + memória longa** | Memory Engine completo, coach chat conversacional, personalidades, insights, weakness/strength engine, planos diário/semanal | 057–059, 082–099, 121–125 | 3A, 4B |
| 5B | **Relatórios & notificações** | Relatório semanal/mensal, narrative engine, smart alerts | 041, 055, 056, 095–097, 119, 136 | 4B |
| 6A | **Guilds, amigos e leaderboards** | Configuração por servidor, sistema de amizades, rankings | 053, 061, 062, 141, 146 | 2B |
| 6B | **Gamificação** | Desafios, conquistas, XP, níveis, temporadas | 051, 052, 117, 151–158 | 6A |
| 6C | **Premium & permissões** | Planos Free/Plus/Pro, feature flags, permission engine | 063, 064 | 6A |
| 7A | **Dashboard Enterprise** | Analytics completos, gráficos, exportação, admin, BI | 049, 050, 164–179 | 3B, 4B |

Prompts de QA (060, 080, 100, 120, 140, 180) não viram planos: cada tarefa de cada
plano já embute teste + revisão, e cada plano termina com um gate de revisão.

**Fora do roadmap por ora** (longo prazo da visão): mobile, API pública, overlay,
marketplace, torneios/scrims/clãs, loja, AI commentator, prediction engine. Adicionar
sub-planos quando o MVP validar o produto.

---

## Marcos

- **M1 — Bot vivo (fim de 1D):** usuário vincula conta Riot e vê o perfil no Discord.
- **M2 — MVP (fim de 3A):** partidas detectadas automaticamente; relatório pós-partida com análise explicativa de IA chega no Discord sem o usuário pedir. *Este é o produto mínimo que justifica divulgar o bot.*
- **M3 — Plataforma (fim de 4B + 3B):** dashboard web, MMR estimado, perfis profundos.
- **M4 — Comunidade (fim de 6C):** servidores configuráveis, gamificação, premium.

---

## Restrições globais (valem para todos os sub-planos)

Copiadas dos prompts 000 e das regras globais:

- TypeScript estrito; **nunca `any`** (ESLint `@typescript-eslint/no-explicit-any: error`).
- **Nunca `console.log`** — sempre `LoggerService` (ESLint `no-console: error`).
- **Nunca `process.env`** fora do módulo de configuração.
- **Nunca acessar Prisma fora de repositórios** (Repository Pattern).
- **Nunca acessar a Riot API fora do Riot Gateway.**
- Toda entidade tem `createdAt`, `updatedAt`, soft delete (`deletedAt`) e FKs explícitas.
- Toda entrada externa é validada (DTOs + validação).
- Nunca chamar Estimated MMR de "MMR oficial".
- Meta de cobertura de testes: 85%.
- Stack fixa: NestJS 11, Prisma 6, PostgreSQL 16, Redis 7, BullMQ, discord.js 14, Node ≥ 22, pnpm.

---

## Riscos principais

| Risco | Impacto | Mitigação |
|---|---|---|
| Rate limit da chave de desenvolvimento Riot (20 req/s, 100 req/2min) | Sincronização lenta com muitos usuários | Rate limiter no Gateway desde o dia 1; solicitar Production API Key na Riot assim que o MVP estiver estável |
| Custo de LLM por partida analisada | Margem | Análise estatística local primeiro (plano 2B); LLM só para a camada explicativa; cache de análises |
| Verificação do bot no Discord aos 100 servidores | Crescimento | Preparar política de privacidade e verificação antes do M2 público |
| Escopo dos prompts é enorme | Nunca lançar | Este roadmap: MVP = 1A→3A; o resto espera |
