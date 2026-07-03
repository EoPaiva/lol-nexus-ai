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

## Documentação

- `docs/LoL-Nexus-AI-Documento-01-Product-Vision.md` — visão de produto
- `docs/superpowers/plans/` — roadmap e planos de implementação por fase
