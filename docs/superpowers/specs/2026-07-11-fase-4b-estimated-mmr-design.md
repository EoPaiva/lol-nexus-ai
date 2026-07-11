# Fase 4B — Estimated MMR + Profile Engine — Design

**Data:** 2026-07-11
**Roadmap:** `docs/superpowers/plans/2026-07-02-roadmap-geral.md`, linha 4B
**Prompts cobertos:** 034 (Estimated MMR Engine), 081 (Player Profile Engine, escopo reduzido),
086 (Trend Engine), 087 (Consistency Engine), 088 (Performance Score, escopo reduzido)
**Depende de:** Fase 4A (concluída)

## Objetivo

Calcular, a partir do histórico de partidas já importado, uma pontuação de habilidade
própria do bot ("MMR Estimada" — nunca chamada de MMR oficial), um índice de
consistência, uma tendência de evolução e um perfil do jogador segmentado por
Global / Campeão / Lane / Fila. Expor tudo isso no comando `/perfil` existente.

## Decisões de escopo (confirmadas com o usuário)

1. **Sem força do oponente na MMR.** O prompt 034 pede "Adversários" como input, mas
   isso exigiria consultar a Riot API pelo rank de cada participante de cada partida
   (até 10 chamadas extras por partida, incluindo jogadores que nunca vincularam conta
   no bot). Fica documentado como melhoria futura.
2. **Profile Engine com 4 dimensões, não 7.** O prompt 081 pede Global, Campeão, Lane,
   Fila, Temporada, Patch e Histórico. Os modelos de Temporada e Patch não existem
   ainda (Patch Engine é a Fase 4C). Esta fase entrega Global, Campeão, Lane e Fila.
3. **Performance Score é auto-relativo, não comparado a servidor/amigos/elo/patch.**
   O prompt 088 pede comparação com servidor, amigos, mesmo campeão, mesmo elo, mesmo
   patch e mesma lane. Comparação com amigos depende da Fase 6A (Friends), e com patch
   da 4C. Fica documentado como melhoria futura.
4. **`/perfil` é expandido nesta mesma fase** (ao invés de ficar só como engines
   backend + script de verificação, como a 4A fez) para já mostrar os resultados no
   Discord.

## Restrição de dados

As 6 engines da Fase 4A (`ObjectiveEngine`, `VisionEngine`, `DamageEngine`,
`GoldEngine`, `FarmEngine`, `TeamfightEngine`, `LaneAnalyzer`) dependem de
`MatchTimeline`, que só é buscada e persistida para partidas importadas **depois**
da 4A. Partidas antigas não têm timeline. Por isso, todas as engines desta fase usam
**apenas colunas já persistidas em `MatchParticipant`/`Match`** (kills, deaths,
assists, cs, goldEarned, visionScore, totalDamageToChampions, championId, lane,
teamId, win, gameDuration, gameCreation, queueId) — disponíveis para 100% do
histórico. Nenhuma migration de banco é necessária nesta fase.

## Componentes

### 1. `MatchParticipantRepository.findHistoryByRiotAccountId`

Novo método: busca as últimas 200 partidas do jogador (via `riotAccountId`), joins
com `Match` para `gameCreation`, `gameDuration`, `queueId`, ordenadas por
`gameCreation` ascendente. Limite de 200 evita crescimento ilimitado de custo de
query conforme o histórico cresce; todas as janelas (últimas 5/10/20/50) operam
dentro desse recorte.

### 2. `PerformanceScoreEngine` (função pura)

Nota 0–100 por partida, combinando métricas normalizadas contra benchmarks fixos:

```
kdaScore     = min(100, kda * 20)                       // KDA 5+ = 100
csScore      = min(100, csPerMin / 10 * 100)             // 10 cs/min = 100
goldScore    = min(100, goldPerMin / 500 * 100)          // 500 gpm = 100
visionScore  = min(100, (visionScore / (gameDuration/60)) / 2 * 100)  // 2 vision/min = 100
kpScore      = killParticipation * 100

performanceScore = kdaScore*0.30 + csScore*0.20 + goldScore*0.20
                 + visionScore*0.15 + kpScore*0.15
```

Reutiliza `computeKda`, `computeCsPerMin`, `computeGoldPerMin`,
`computeKillParticipation` de `statistics-engine.ts` (não duplica lógica).

Benchmarks são fixos e não diferenciam lane/role — limitação conhecida e
documentada (suporte e jungle naturalmente têm CS/min menor; isso é aceitável para
uma v1 e pode ser refinado depois com benchmarks por lane).

### 3. `ConsistencyEngine` (função pura)

Para as mesmas 5 métricas normalizadas, calcula o coeficiente de variação
(desvio padrão / média) ao longo do histórico e inverte numa nota:

```
avgCV = média dos CVs das 5 métricas
consistencyIndex = clamp(100 - avgCV * 100, 0, 100)
```

Exige no mínimo 5 partidas. Com menos, retorna `{ hasEnoughData: false }` ao invés
de lançar erro ou devolver `NaN`.

### 4. `TrendEngine` (função pura)

Compara a média do `performanceScore` na janela recente (últimas
`min(10, floor(total/2))` partidas) contra a janela anterior de mesmo tamanho:

```
delta = recentAvg - previousAvg

se total < 6                        → "dados_insuficientes"
se CV(performanceScore) > 0.4       → "oscilando"  (alta variação, sem tendência clara)
se |delta| < 5                      → "estável"
se delta > 0                        → "subindo"
senão                                → "caindo"
```

### 5. `EstimatedMmrEngine` (função pura)

Combina os sinais acima numa pontuação âncorada em 1000, sempre rotulada
**"MMR Estimada"** (nunca "MMR" sozinho, nunca "oficial"):

```
mmrEstimada = 1000
  + (avgPerformanceScore - 50) * 8   // desempenho: até ±400
  + (winratePct - 50) * 6            // winrate: até ±300
  + (consistencyIndex - 50) * 2      // consistência: até ±100 (modificador menor)
  + trendDelta * 3                   // tendência: pequeno bônus/penalidade

clamp(mmrEstimada, 0, 3000)
```

Pesos escolhidos para refletir a prioridade implícita do prompt 034 (desempenho e
winrate como sinais primários; consistência e tendência como modificadores
secundários). São heurísticos e ajustáveis — não calibrados contra MMR real, porque
não temos acesso a MMR real da Riot (é privado). Isso é declarado explicitamente no
retorno da engine e em qualquer texto de UI.

### 6. `ProfileEngine` (orquestrador, função pura sobre o array de partidas)

Recebe o histórico completo e monta:

- **Perfil Global:** todas as partidas — winrate, KDA médio, CS/min médio,
  gold/min médio, vision médio, MMR Estimada, consistência, tendência.
- **Perfil por Campeão:** agrupado por `championId`, só inclui campeões com ≥3
  partidas no recorte. Ordenado por partidas jogadas (top N para exibição).
- **Perfil por Lane:** agrupado por `lane`, mesmo mínimo de 3 partidas.
- **Perfil por Fila:** agrupado por `queueId`, mesmo mínimo de 3 partidas. MMR
  Estimada por fila também é calculada aqui (o conceito de MMR real da Riot já é
  por fila, então faz sentido replicar isso). Para exibição, `queueId` é traduzido
  para um rótulo legível (ex.: `420` → "Ranked Solo/Duo", `440` → "Ranked Flex",
  `450` → "ARAM") via um mapa estático local em `profile/`; filas fora desse mapa
  caem em `"Fila {queueId}"` como fallback. Não depende da Fase 4C (Knowledge
  Engine) — é só uma tabela fixa das filas mais comuns.

Se o histórico total tiver menos de 5 partidas, o perfil retorna
`{ hasEnoughData: false }` para todas as seções que dependem de mínimo amostral,
com uma mensagem amigável ao invés de números quebrados.

### 7. `ProfileService` (novo módulo `profile/`)

`ProfileService.buildProfile(riotAccountId): Promise<PlayerProfileDto>` — injeta
`MatchParticipantRepository` e chama `ProfileEngine` sobre o resultado da query.
Sem cache nesta fase (escala atual do bot não justifica); pode ser revisitado
depois se `/perfil` for chamado com muita frequência.

### 8. Discord: `PerfilCommand` + `EmbedFactory`

`PerfilCommand` passa a chamar `ProfileService.buildProfile` além de
`AccountLinkingService.getProfile`. `EmbedFactory` ganha um método
`playerProfile(riotAccount, profile)` que monta:

- Header atual (Riot ID + região) — sem buscar ícone novo, para não adicionar
  chamada de API extra nesta fase.
- Campo "MMR Estimada" com disclaimer curto ("estimativa interna, não é a MMR
  oficial da Riot").
- Campos Consistência, Tendência, Winrate.
- Campo "Top Campeões" (até 3) e "Top Lanes" (até 3) com winrate de cada.
- Se `hasEnoughData: false`, embed simplificado pedindo para jogar mais partidas.

## Testes

- Unit tests por engine pura (`*.spec.ts`), cobrindo: cálculo correto, mínimo
  amostral não atingido, valores no limite (clamp 0/100, clamp 0/3000).
- `ProfileService` testado com repository mockado (mesmo padrão estabelecido:
  objeto literal com `jest.fn()`, cast único `unknown as X`).
- `PerfilCommand`/`EmbedFactory` testados com `ProfileService` mockado.
- Script `verify:profile` (mesmo padrão de `verify:analysis`, `verify:sync` etc.):
  roda `ProfileService.buildProfile` contra dados reais de um `riotAccountId` de
  teste e imprime o resultado, para verificação ao vivo antes do merge.

## Fora de escopo (documentado, não implementado nesta fase)

- Força do oponente no cálculo de MMR Estimada.
- Perfil por Temporada e por Patch (dependem da Fase 4C).
- Comparação de Performance Score com servidor/amigos (depende da Fase 6A).
- Enriquecimento com engines de timeline da 4A (objetivos, teamfight, lane) —
  cobrem só partidas importadas após a 4A.
- Cache do resultado de `/perfil`.
- Benchmarks de Performance Score diferenciados por lane/role.
