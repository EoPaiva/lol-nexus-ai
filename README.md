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

## Comandos do Discord

- `/ping` — verifica a latência do bot
- `/vincular <nome> <tag> <regiao>` — vincula sua conta Riot ao seu Discord
- `/perfil` — mostra sua conta Riot vinculada

## Sincronização automática

Depois que um usuário usa `/vincular`, o sistema mantém a conta em dia sozinho, sem
nenhuma ação manual:

1. `SchedulerService` roda a cada 5 minutos e, para cada conta Riot vinculada ativa,
   tenta adquirir um cooldown de 4 minutos no Redis (`SET NX EX`, atômico). Se a conta
   já está em cooldown, é pulada nesse ciclo.
2. Quando o cooldown é adquirido, um job é enfileirado na fila `riot-sync` (BullMQ).
3. O worker de `riot-sync` (`RiotSyncService`) descobre partidas novas
   (`MatchDiscoveryService`, que nunca reconsulta partidas já salvas) e enfileira uma
   na fila `match-import` para cada partida nova, além de atualizar o ranked atual
   (solo/flex, tier, rank, LP, vitórias/derrotas) da conta.
4. O worker de `match-import` (`MatchImportService`) busca a partida completa no Riot
   Gateway e persiste `Match` + `MatchParticipant` (idempotente — reimportar a mesma
   partida não duplica nada).

Nenhum desses componentes acessa a Riot API fora do Riot Gateway (Fase 1C).

## Documentação

- `docs/LoL-Nexus-AI-Documento-01-Product-Vision.md` — visão de produto
- `docs/superpowers/plans/` — roadmap e planos de implementação por fase
