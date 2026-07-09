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
- `/configurar-canal <canal>` — (admin) define o canal do servidor onde os relatórios pós-partida serão enviados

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

## Relatório pós-partida

Assim que `MatchImportService` termina de persistir uma partida nova, o usuário recebe
automaticamente uma DM no Discord com o relatório daquela partida:

1. `StatisticsEngine` calcula estatísticas puras da partida (KDA, CS/min, gold/min,
   participação em abates) a partir dos dados já persistidos em `MatchParticipant`.
2. `HistoricalComparisonService` compara essas estatísticas com a média das últimas 10
   partidas do próprio jogador (nunca contra um valor fixo/hardcoded) e classifica cada
   métrica como tendência de alta, queda ou estável. Na primeira partida registrada da
   conta, a comparação é `null` (sem histórico ainda).
3. `EmbedFactory.postGameReport` monta um embed do Discord com o resultado (vitória ou
   derrota), as estatísticas da partida e as setas de comparação com o histórico.
4. `NotificationService` envia esse embed por DM ao usuário dono da conta vinculada.
   Falhas no envio (ex.: DMs fechadas) só geram um log de aviso — nunca derrubam o job de
   importação da fila.

Para inspecionar o relatório de uma partida específica sem depender da DM:
`pnpm verify:report <matchId> <riotAccountId>`.

## AI Coach

Logo após o relatório estatístico, o usuário recebe uma segunda DM com uma análise
explicativa gerada por LLM (Gemini 2.5 Flash, free tier — sem custo de API):

1. `ContextBuilder` monta um contexto compacto a partir do `PostGameReportDto` já
   calculado (nunca envia dados brutos da partida para a LLM) mais os resumos curtos das
   últimas análises do jogador — uma memória curta que dá continuidade sem precisar de um
   motor de memória completo (isso fica para a Fase 5A).
2. `PromptBuilder` monta um prompt versionado (`COACH_PROMPT_VERSION`) exigindo resposta
   em JSON estrito.
3. `GeminiGatewayService` chama a Gemini API; o `coach-response.parser` interpreta a
   resposta de forma defensiva — se a LLM devolver algo malformado, cai num fallback sem
   nunca lançar exceção.
4. `AiCoachService` faz cache por `(riotAccountId, matchId)`: se a partida já foi
   analisada, reaproveita o resultado e nunca rechama a LLM (controle de custo).
5. `EmbedFactory.coachAnalysis` monta o embed (resumo, erros, acertos, próximos passos) e
   `NotificationService` envia por DM, isolado num try/catch próprio — uma falha na IA
   (chave ausente, rate limit, timeout) nunca impede a DM estatística de chegar.

Limitações atuais (adiadas para a Fase 5A): sem memória longa, sem chat conversacional,
sem personalidades, sem planos diário/semanal.

Para inspecionar a análise de uma partida específica sem depender da DM:
`pnpm verify:coach <matchId> <riotAccountId>`.

## Canal de notificações

Por padrão, os relatórios pós-partida (estatístico + análise de IA) chegam por DM direta
ao usuário dono da conta. Um administrador do servidor (permissão "Gerenciar Servidor")
pode redirecionar essas notificações para um canal de texto do servidor:

1. `/configurar-canal <canal>` salva o canal escolhido para aquele servidor.
2. A partir da próxima vez que o usuário rodar `/vincular` **nesse servidor**, sua conta
   passa a "pertencer" a esse servidor para fins de notificação (o servidor mais recente
   onde o `/vincular` foi usado).
3. Com canal configurado, as duas mensagens (relatório + análise de IA) de qualquer membro
   vinculado àquele servidor vão para o canal em vez de DM. Sem canal configurado
   (ou se o canal salvo for deletado/inacessível), o comportamento continua sendo DM —
   nunca os dois ao mesmo tempo.

## Documentação

- `docs/LoL-Nexus-AI-Documento-01-Product-Vision.md` — visão de produto
- `docs/superpowers/plans/` — roadmap e planos de implementação por fase
