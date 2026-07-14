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

O relatório pós-partida chega com um botão **"🧠 Análise do Coach IA"** anexado — a
análise explicativa gerada por LLM (Gemini 2.5 Flash, free tier — sem custo de API) é
gerada sob demanda, só quando alguém clica:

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
   analisada, reaproveita o resultado e nunca rechama a LLM (controle de custo) — cliques
   repetidos no botão são instantâneos após o primeiro.
5. Ao clicar, `CoachAnalysisButtonHandler` decodifica `matchId`/`riotAccountId` do
   `customId` do botão, chama `AiCoachService.analyzeMatch` e responde com o embed de
   `EmbedFactory.coachAnalysis`. Uma falha na IA (chave ausente, rate limit, timeout)
   nunca derruba a interação — vira uma mensagem de erro amigável.

Limitações atuais (adiadas para a Fase 5A): sem memória longa, sem chat conversacional,
sem personalidades, sem planos diário/semanal.

Para inspecionar a análise de uma partida específica sem depender do botão:
`pnpm verify:coach <matchId> <riotAccountId>`.

## Canal de notificações

Por padrão, o relatório pós-partida chega por DM direta ao usuário dono da conta. Um
administrador do servidor (permissão "Gerenciar Servidor") pode redirecionar essas
notificações para um canal de texto do servidor:

1. `/configurar-canal <canal>` salva o canal escolhido para aquele servidor.
2. A partir da próxima vez que o usuário rodar `/vincular` **nesse servidor**, sua conta
   passa a "pertencer" a esse servidor para fins de notificação (o servidor mais recente
   onde o `/vincular` foi usado).
3. Com canal configurado, o relatório (embed + botão de análise de IA) de qualquer membro
   vinculado àquele servidor vai para o canal em vez de DM. Sem canal configurado
   (ou se o canal salvo for deletado/inacessível), o comportamento continua sendo DM.

## Engines de análise

Além das estatísticas e comparação histórica já usadas no relatório pós-partida (Fase
2B), o sistema calcula métricas derivadas mais ricas a partir de duas fontes: os dados
brutos da partida (já persistidos em `Match.rawData` desde a Fase 2A) e a **Timeline**
da partida (frames a cada minuto + eventos granulares — kills, objetivos, wards,
prédios), buscada e persistida em `MatchTimeline.rawData` logo após o import de cada
partida nova (best-effort: uma falha ao buscar a timeline nunca impede o resto do
import nem a notificação).

Seis engines, todos funções puras e testadas isoladamente:

- **`ObjectiveEngine`** — totais de dragões/barões/arautos/torres/inibidores do time,
  participação individual (quem realmente acertou o abate do objetivo) e detecção de
  alma de dragão.
- **`VisionEngine`** — vision score por minuto, eficiência de wards (colocadas vs.
  destruídas) e contagem de eventos de warding por jogador.
- **`DamageEngine`** — distribuição de dano (físico/mágico/verdadeiro), dano por minuto,
  taxa de mitigação e participação no dano a objetivos do time.
- **`GoldEngine`** — curva de gold/XP ao longo da partida, diferença de gold contra
  qualquer outro jogador em um instante específico, e detecção de "power spikes"
  (saltos de gold que indicam compra de item importante).
- **`FarmEngine`** — split de CS entre rota e jungle, curva de CS e diferença de CS
  contra outro jogador ao longo do tempo (reaproveita `computeCsPerMin` do
  `StatisticsEngine` da Fase 2B).
- **`TeamfightEngine`** — detecta lutas em equipe agrupando abates próximos no tempo e
  no espaço (clustering guloso, não heurística de IA), descartando escaramuças
  isoladas abaixo do mínimo de abates configurado.
- **`LaneAnalyzer`** — encontra o oponente de rota, divide a partida em fases
  (early/mid/late game) e calcula a pressão de rota (diferença média de gold/XP) contra
  o oponente direto.

Estes engines ainda **não têm exposição em Discord nem no dashboard** — são a camada de
cálculo, verificada e testada nesta fase, que as Fases 3B/4B/5A vão consumir (dashboard
web, Estimated MMR, coach avançado). Mesmo padrão da Fase 2B, onde `StatisticsEngine`
só ganhou uma superfície visível (o relatório pós-partida) numa task posterior.

Para inspecionar todos os engines rodando sobre uma partida real (com e sem timeline
disponível):
`pnpm verify:analysis <matchId> <riotAccountId>`.

## Estimated MMR & Profile Engine

A partir da Fase 4B, `/perfil` deixa de mostrar só a conta vinculada e passa a agregar
o histórico de partidas (últimas 200) em um perfil de desempenho, quebrado por
dimensão: Global, por Campeão, por Lane e por Fila (cada quebra só aparece se tiver
pelo menos 3 partidas — abaixo disso, as partidas continuam contando no Global, mas não
formam um grupo próprio).

Para cada dimensão, calcula-se:

- **Performance Score** (Fase 2B/4A) — média das partidas do grupo.
- **Consistência** — `ConsistencyEngine`, baseado no coeficiente de variação do
  Performance Score entre partidas (mínimo de 5 partidas para ter dado).
- **Tendência** — `TrendEngine`, compara a metade mais recente do histórico contra a
  mais antiga (mínimo de 6 partidas).
- **MMR Estimada** — `EstimatedMmrEngine`, fórmula heurística própria (baseline 1000,
  ajustada por Performance Score, winrate, consistência e tendência, clampada em
  `[0, 3000]`).

**Limitações de escopo, deixadas explícitas no próprio embed:**

- É uma estimativa interna, **não a MMR oficial da Riot** (que é privada e nunca exposta
  pela API pública) — os pesos da fórmula são heurísticos, não calibrados contra dados
  reais de matchmaking.
- Não considera força do time adversário (MMR/elo dos oponentes).
- Não segmenta por temporada ou patch — o histórico usado é sempre o mais recente
  disponível, sem corte por data.
- Não compara com servidor ou amigos — é um número absoluto, sem ranking relativo.

Achado real durante a verificação ao vivo desta fase: a Riot API retorna `lane` como a
string literal `"Invalid"` para participantes de partidas de Arena (fila 1750), não a
string vazia usada nos fixtures sintéticos originais — sem o fix, `/perfil` mostraria
"Invalid" como se fosse uma lane de verdade no campo "Top Lanes". Corrigido e coberto
por teste de regressão.

Para inspecionar o perfil calculado para uma conta real:
`pnpm verify:profile <riotAccountId>`.

## Dashboard Web

A partir da Fase 3B, o dashboard web dá aos jogadores uma interface própria (fora do
Discord) para explorar o histórico de partidas e os engines de análise da Fase 3A, com
o mesmo tema visual "Hextech/Katarina" dos embeds do bot: fonte Cinzel para títulos,
paleta dourado/carmesim/aço sobre fundo escuro, animações via framer-motion e splash
arts da Katarina buscadas do Data Dragon.

Stack: Next.js 15 (App Router) + React 19 + TypeScript (estrito) + Tailwind CSS 4 +
framer-motion, testado com Vitest + Testing Library.

Para rodar em paralelo ao backend (portas 3000 e 3001):

```bash
pnpm --filter @lol-nexus/backend start:dev
pnpm --filter @lol-nexus/web dev
```

Ainda não há OAuth real — autenticação de verdade fica fora do escopo desta fase. A
tela `/login` busca as contas Riot já vinculadas via `/vincular` no Discord
(`GET /api/dashboard/accounts`) e deixa o jogador escolher qual delas assume no
dashboard; a escolha é persistida em `localStorage` e reaproveitada pelas páginas
seguintes.

Quatro páginas:

- `/login` — lista de contas vinculadas, ponto de entrada.
- `/` — home: hero com splash art da Katarina, estatísticas recentes, última partida e
  ranked atual.
- `/historico` — histórico de partidas com filtros, paginação e match cards animados.
- `/partida/[matchId]` — detalhe de uma partida: timeline, gráficos dos engines de
  análise (Fase 3A) e o botão de coach IA.

Quatro rotas do backend consumidas, todas sob `api/dashboard`:

- `GET /accounts`
- `GET /accounts/:id/summary`
- `GET /accounts/:id/matches`
- `GET /matches/:matchId`

Testes:

```bash
pnpm --filter @lol-nexus/web test     # Vitest + Testing Library
pnpm --filter @lol-nexus/web lint
pnpm --filter @lol-nexus/web build
```

## Documentação

- `docs/LoL-Nexus-AI-Documento-01-Product-Vision.md` — visão de produto
- `docs/superpowers/plans/` — roadmap e planos de implementação por fase
