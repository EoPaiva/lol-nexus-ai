# Fase 3A — AI Coach v1

**Data:** 2026-07-09
**Depende de:** 2B (Statistics Engine + Relatório Pós-Partida) ✅
**Escopo (roadmap geral):** Prompt Builder, Context Builder, integração LLM (Claude API),
análise explicativa da partida, memória curta de conselhos.
**Fora de escopo aqui** (adiado para a Fase 5A, já registrado no roadmap): Memory Engine
completo (Long/Pattern/Conversation/Season/Behavior Memory — prompt 038), coach chat
conversacional, Personality Engine, planos diário/semanal, weakness/strength engine.
Fase 3A entrega só a explicação pós-partida (resumo, erros, acertos, próximos passos) com
uma memória curta simples (últimas análises do jogador), não o motor de memória completo.

## Objetivo

Este é o marco M2 do roadmap (fim do MVP): quando uma partida nova chega via
`NotificationService` (Fase 2B), o usuário passa a receber, junto do relatório
estatístico já existente, uma análise explicativa gerada por LLM (Claude API) — sem
precisar pedir.

## Decisões de arquitetura

- **Modelo: Claude Haiku 4.5** (`claude-haiku-4-5-20251001`), decisão do usuário. Custo
  por chamada é uma preocupação real (risco já mapeado no roadmap: "análise explicativa
  roda automaticamente por partida de cada usuário vinculado"), e Haiku é o modelo mais
  barato da família atual. Constante nomeada `AI_COACH_MODEL`, não hardcoded inline —
  fácil de trocar depois sem caçar strings mágicas.
- **`@anthropic-ai/sdk` oficial**, não fetch cru. O SDK já resolve timeout e retry básico
  de rede; não vamos duplicar `RiotRetryService`/`RiotCircuitBreakerService` para um único
  provedor cuja chamada é sempre pontual (uma por partida, não em rajada) — decisão YAGNI,
  mesma lógica já aplicada ao dispensar um barramento de eventos na Fase 2B.
- **Cache de análise por `(riotAccountId, matchId)`** — mitigação de custo já prevista no
  roadmap ("cache de análises"). `CoachAdvice` tem `@@unique([riotAccountId, matchId])`;
  antes de chamar a LLM, `AiCoachService` verifica se já existe uma análise persistida
  para essa partida+conta e a reaproveita, nunca rechama a API para a mesma partida.
- **Memória curta = últimos resumos truncados, não um motor de memória.** Cada
  `CoachAdvice` grava um `summary` (string curta) além do `analysis` completo (JSON). O
  `ContextBuilder` busca os últimos N `summary` do jogador (excluindo a partida atual) e
  injeta como contexto — dá continuidade às análises sem precisar do Memory Engine
  completo da Fase 5A (Long/Pattern/Conversation/Season/Behavior Memory ficam fora).
- **Nunca enviar dados brutos da partida (`Match.rawData`) para a LLM.** O contexto só
  leva estatísticas já computadas (`PostGameReportDto`, que a Fase 2B já produz) mais os
  resumos curtos anteriores — pequeno o suficiente para não precisar de um compressor de
  tokens dedicado nesta fase. "Controle de tokens" real (prompt 122/124) vira relevante
  quando a Timeline (Fase 4A) entrar no contexto; documentado como próximo passo, não
  implementado agora.
- **Prompt versionado, mas sem infraestrutura de versionamento.** `PromptBuilder` embute
  uma constante `COACH_PROMPT_VERSION = 'v1'` no DTO de saída, suficiente para saber qual
  versão de prompt gerou uma análise já persistida. Um sistema completo de versionamento
  com histórico/rollback de templates (prompt 039 fala nisso) é over-engineering para a
  v1 — YAGNI até que haja um segundo prompt em produção.
- **Parsing defensivo da resposta da LLM.** A LLM é instruída via system prompt a
  responder só em JSON estrito, mas texto de modelo não é 100% confiável. O parser tenta
  `JSON.parse`; se falhar ou os campos não baterem com o formato esperado, cai num
  fallback que usa o texto bruto como `summary` e arrays vazios para o resto — nunca
  lança exceção que derrubaria o pipeline de notificação.
- **Falha da IA nunca derruba a notificação estatística já funcionando.** Mesmo padrão de
  isolamento da Fase 2B-Task 7: o embed de análise de IA é enviado em uma chamada separada
  dentro do próprio try/catch de `notifyOne`, depois do embed estatístico já ter sido
  enviado com sucesso. Se a chamada à Claude API falhar (chave ausente/inválida, rate
  limit, timeout), loga warning e simplesmente não envia o segundo embed — o usuário ainda
  recebe o relatório estatístico normalmente.
- **`AI_COACH_MODEL` isolado num módulo próprio (`src/ai-coach/`)**, mesma disciplina de
  encapsulamento já usada no Riot Gateway: nenhum outro módulo importa `@anthropic-ai/sdk`
  diretamente, só `ClaudeGatewayService`.

## Restrições globais (lembrete)

TypeScript estrito, nunca `any`; nunca `console.log`; nunca `process.env` fora do config;
nunca Prisma fora de repositórios; nunca acessar a Claude API fora de `ClaudeGatewayService`
(mesma regra do Riot Gateway); toda entidade com `createdAt`/`updatedAt`/soft delete;
"nunca valores fixos" segue valendo — a comparação histórica da Fase 2B continua sendo a
única fonte de baseline, a IA só explica os números que a Statistics Engine já calculou.

---

## Task 1 — Schema `CoachAdvice` + `CoachAdviceRepository` + módulo

**Arquivos:**
- `apps/backend/prisma/schema.prisma` (novo model `CoachAdvice`, relations em
  `RiotAccount` e `Match`)
- `apps/backend/prisma/migrations/.../migration.sql` (gerada via `prisma migrate dev`)
- `apps/backend/src/coach-advice/coach-advice.repository.ts` (novo)
- `apps/backend/src/coach-advice/coach-advice.repository.spec.ts` (novo)
- `apps/backend/src/coach-advice/coach-advice.module.ts` (novo, não-global)
- `apps/backend/test/coach-advice/coach-advice.repository.int-spec.ts` (novo)

**Passos:**
1. Model:
   ```prisma
   model CoachAdvice {
     id            String      @id @default(uuid())
     riotAccountId String
     riotAccount   RiotAccount @relation(fields: [riotAccountId], references: [id])
     matchId       String
     match         Match       @relation(fields: [matchId], references: [id])
     summary       String
     analysis      Json
     createdAt     DateTime    @default(now())
     updatedAt     DateTime    @updatedAt
     deletedAt     DateTime?

     @@unique([riotAccountId, matchId])
     @@index([riotAccountId])
     @@index([deletedAt])
   }
   ```
   Adicionar `coachAdvices CoachAdvice[]` em `RiotAccount` e em `Match`.
2. `CoachAdviceRepository`:
   ```ts
   findByMatchAndAccount(matchId: string, riotAccountId: string): Promise<CoachAdvice | null> {
     return this.prisma.coachAdvice.findUnique({
       where: { riotAccountId_matchId: { riotAccountId, matchId } },
     });
   }

   findRecentSummaries(riotAccountId: string, excludeMatchId: string, limit: number): Promise<string[]> {
     return this.prisma.coachAdvice
       .findMany({
         where: { riotAccountId, matchId: { not: excludeMatchId } },
         orderBy: { createdAt: 'desc' },
         take: limit,
         select: { summary: true },
       })
       .then((rows) => rows.map((r) => r.summary));
   }

   create(data: { riotAccountId: string; matchId: string; summary: string; analysis: Prisma.InputJsonValue }): Promise<CoachAdvice> {
     return this.prisma.coachAdvice.create({ data });
   }
   ```
3. Módulo não-global, exporta `CoachAdviceRepository`, mesmo padrão de
   `MatchParticipantsModule`.
4. Teste unitário mockando Prisma (padrão `{ ... } as unknown as PrismaService`).
5. Teste de integração: cria conta+partida, grava 2 `CoachAdvice`, confirma
   `findRecentSummaries` retorna na ordem certa e respeita `limit`/exclusão da partida
   atual; confirma `findByMatchAndAccount` retorna `null` quando não existe e o registro
   quando existe; confirma a constraint `@@unique` rejeita duplicata. Cleanup no
   `afterEach` na ordem FK-segura: `coachAdvice` → `matchParticipant` → `match` →
   `riotAccount` → `user`.

**Commit:** `feat: schema CoachAdvice + CoachAdviceRepository`

**Critérios de aceite:** migration aplicada sem erro; testes novos (unit + integration)
verdes; suíte completa verde; lint limpo.

---

## Task 2 — Config `ANTHROPIC_API_KEY`

**Arquivos:**
- `apps/backend/src/config/env.validation.ts` (modificado)
- `apps/backend/src/config/app-config.service.ts` (modificado)
- `apps/backend/src/config/app-config.service.spec.ts` (modificado)

**Passos:**
1. `env.validation.ts`: adicionar `ANTHROPIC_API_KEY?: string` na interface e
   `ANTHROPIC_API_KEY: Joi.string().allow('').optional()` no schema Joi — mesmo padrão de
   `RIOT_API_KEY`/`DISCORD_TOKEN`.
2. `app-config.service.ts`: adicionar getter `anthropicApiKey` seguindo exatamente o
   mesmo formato de `riotApiKey` (string vazia → `undefined`).
3. Teste: estender o teste existente "converte RIOT_API_KEY e DISCORD_TOKEN vazios em
   undefined" (ou um novo caso equivalente) para cobrir `ANTHROPIC_API_KEY`.

**Commit:** `feat: config ANTHROPIC_API_KEY`

**Critérios de aceite:** teste novo verde; suíte completa verde; lint limpo. Nenhum outro
arquivo tocado.

---

## Task 3 — `ClaudeGatewayService` (facade sobre `@anthropic-ai/sdk`)

**Arquivos:**
- `apps/backend/package.json` (adiciona dependência `@anthropic-ai/sdk`)
- `apps/backend/src/ai-coach/claude-gateway.service.ts` (novo)
- `apps/backend/src/ai-coach/claude-gateway.service.spec.ts` (novo)
- `apps/backend/src/ai-coach/ai-coach.constants.ts` (novo — `AI_COACH_MODEL`,
  `AI_COACH_MAX_TOKENS`)
- `apps/backend/src/ai-coach/ai-coach.module.ts` (novo, não-global, só registra
  `ClaudeGatewayService` por enquanto — as próximas tasks acrescentam providers ao mesmo
  módulo)

**Passos:**
1. `ai-coach.constants.ts`:
   ```ts
   export const AI_COACH_MODEL = 'claude-haiku-4-5-20251001';
   export const AI_COACH_MAX_TOKENS = 1024;
   ```
2. `ClaudeGatewayService`:
   ```ts
   @Injectable()
   export class ClaudeGatewayService {
     private readonly client: Anthropic;

     constructor(private readonly config: AppConfigService) {
       this.client = new Anthropic({ apiKey: this.config.anthropicApiKey ?? '' });
     }

     async generateAnalysis(prompt: { system: string; user: string }): Promise<string> {
       const response = await this.client.messages.create({
         model: AI_COACH_MODEL,
         max_tokens: AI_COACH_MAX_TOKENS,
         system: prompt.system,
         messages: [{ role: 'user', content: prompt.user }],
       });

       const block = response.content[0];
       if (block === undefined || block.type !== 'text') {
         throw new Error('Resposta da Claude API sem bloco de texto');
       }

       return block.text;
     }
   }
   ```
3. Teste unitário: mocka `client.messages.create` (via injeção de um cliente fake no
   construtor ou mock do módulo `@anthropic-ai/sdk` — decisão do implementer, seguindo o
   padrão de mocking já estabelecido). Casos: retorna o texto corretamente; lança erro
   claro se `content[0]` não for bloco de texto (ex.: resposta vazia).
4. Nenhum outro módulo deve importar `@anthropic-ai/sdk` diretamente — só este arquivo.

**Commit:** `feat: ClaudeGatewayService (facade Claude API)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint/build limpos.
Sem chamada real à Claude API nos testes (tudo mockado).

---

## Task 4 — `ContextBuilder` (função pura)

**Arquivos:**
- `apps/backend/src/ai-coach/context-builder.ts` (novo)
- `apps/backend/src/ai-coach/context-builder.spec.ts` (novo)

**Passos:**
1. Tipo `CoachContext` e função pura, sem classe/DI (mesma decisão de
   `StatisticsEngine`/`match-import.mapper.ts`):
   ```ts
   export interface CoachContext {
     championName: string;
     gameVersion: string;
     win: boolean;
     kills: number;
     deaths: number;
     assists: number;
     kda: number;
     csPerMin: number;
     goldPerMin: number;
     visionScore: number;
     killParticipation: number;
     comparison: ComparisonResult | null;
     recentSummaries: string[];
   }

   export function buildCoachContext(
     report: PostGameReportDto,
     gameVersion: string,
     recentSummaries: string[],
   ): CoachContext {
     return {
       championName: report.championName,
       gameVersion,
       win: report.win,
       kills: report.kills,
       deaths: report.deaths,
       assists: report.assists,
       kda: report.kda,
       csPerMin: report.csPerMin,
       goldPerMin: report.goldPerMin,
       visionScore: report.visionScore,
       killParticipation: report.killParticipation,
       comparison: report.comparison,
       recentSummaries,
     };
   }
   ```
   (`gameVersion` vem separado porque `PostGameReportDto` hoje não carrega esse campo —
   `AiCoachService`, na Task 6, busca em `Match.gameVersion` via `MatchRepository.findById`,
   já disponível desde a Fase 2A.)
2. Teste unitário: confirma o mapeamento campo a campo a partir de um `PostGameReportDto`
   de exemplo, incluindo o caso `comparison: null` (primeira partida) passando através
   sem transformação.

**Commit:** `feat: ContextBuilder (monta contexto para o AI Coach)`

**Critérios de aceite:** teste novo verde; suíte completa verde; lint limpo.

---

## Task 5 — `PromptBuilder` + parser defensivo da resposta

**Arquivos:**
- `apps/backend/src/ai-coach/prompt-builder.ts` (novo)
- `apps/backend/src/ai-coach/prompt-builder.spec.ts` (novo)
- `apps/backend/src/ai-coach/coach-analysis.dto.ts` (novo)
- `apps/backend/src/ai-coach/coach-response.parser.ts` (novo)
- `apps/backend/src/ai-coach/coach-response.parser.spec.ts` (novo)

**Passos:**
1. `coach-analysis.dto.ts`:
   ```ts
   export interface CoachAnalysisDto {
     matchId: string;
     summary: string;
     mistakes: string[];
     strengths: string[];
     nextSteps: string[];
     promptVersion: string;
   }
   ```
2. `prompt-builder.ts` — função pura, versionada:
   ```ts
   export const COACH_PROMPT_VERSION = 'v1';

   export function buildCoachPrompt(context: CoachContext): { system: string; user: string } {
     const system =
       'Você é um coach de League of Legends. Responda ESTRITAMENTE em JSON válido, ' +
       'sem markdown e sem texto fora do JSON, no formato exato: ' +
       '{"summary": string, "mistakes": string[], "strengths": string[], "nextSteps": string[]}. ' +
       'Seja objetivo, cite números concretos do contexto quando fizer sentido, e evite ' +
       'repetir literalmente os últimos resumos do jogador — construa em cima deles.';

     const user = JSON.stringify(context);

     return { system, user };
   }
   ```
3. `coach-response.parser.ts` — parsing defensivo, nunca lança:
   ```ts
   export function parseCoachAnalysis(matchId: string, rawText: string): CoachAnalysisDto {
     try {
       const parsed = JSON.parse(rawText) as Record<string, unknown>;
       const toStringArray = (value: unknown): string[] =>
         Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

       return {
         matchId,
         summary: typeof parsed.summary === 'string' ? parsed.summary : rawText,
         mistakes: toStringArray(parsed.mistakes),
         strengths: toStringArray(parsed.strengths),
         nextSteps: toStringArray(parsed.nextSteps),
         promptVersion: COACH_PROMPT_VERSION,
       };
     } catch {
       return {
         matchId,
         summary: rawText,
         mistakes: [],
         strengths: [],
         nextSteps: [],
         promptVersion: COACH_PROMPT_VERSION,
       };
     }
   }
   ```
4. Testes: `prompt-builder.spec.ts` confirma que o `system` exige JSON estrito e que
   `user` é o contexto serializado (ida e volta via `JSON.parse` bate com o `context`
   original). `coach-response.parser.spec.ts` cobre: JSON válido e completo; JSON válido
   com campos faltando/tipos errados (cai nos defaults); texto que não é JSON algum (cai
   no fallback com `rawText` como `summary`); array com itens não-string misturados
   (filtra, não quebra).

**Commit:** `feat: PromptBuilder + parser defensivo da resposta da IA`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Nenhum
teste depende de uma chamada real à Claude API.

---

## Task 6 — `AiCoachService` (orquestrador + cache)

**Arquivos:**
- `apps/backend/src/ai-coach/ai-coach.service.ts` (novo)
- `apps/backend/src/ai-coach/ai-coach.service.spec.ts` (novo)
- `apps/backend/src/ai-coach/ai-coach.module.ts` (modificado — acrescenta
  `AiCoachService` aos providers/exports, importa `CoachAdviceModule`,
  `PostGameReportModule`, `MatchesModule`)

**Passos:**
1. Constante `RECENT_SUMMARIES_LIMIT = 3` e `MAX_SUMMARY_LENGTH = 280` (memória curta —
   trunca o resumo persistido, não o `analysis` completo).
2. `AiCoachService.analyzeMatch(matchId: string, riotAccountId: string): Promise<CoachAnalysisDto>`:
   ```ts
   async analyzeMatch(matchId: string, riotAccountId: string): Promise<CoachAnalysisDto> {
     const cached = await this.coachAdvice.findByMatchAndAccount(matchId, riotAccountId);
     if (cached) {
       return cached.analysis as CoachAnalysisDto;
     }

     const report = await this.postGameReport.buildReport(matchId, riotAccountId);
     const match = await this.matchRepository.findById(matchId);
     if (!match) {
       throw new Error(`Match not found: ${matchId}`);
     }

     const recentSummaries = await this.coachAdvice.findRecentSummaries(
       riotAccountId,
       matchId,
       RECENT_SUMMARIES_LIMIT,
     );

     const context = buildCoachContext(report, match.gameVersion, recentSummaries);
     const prompt = buildCoachPrompt(context);
     const rawText = await this.claudeGateway.generateAnalysis(prompt);
     const analysis = parseCoachAnalysis(matchId, rawText);

     await this.coachAdvice.create({
       riotAccountId,
       matchId,
       summary: analysis.summary.slice(0, MAX_SUMMARY_LENGTH),
       analysis: analysis as unknown as Prisma.InputJsonValue,
     });

     return analysis;
   }
   ```
3. Testes: cache-hit retorna sem chamar `claudeGateway`/`postGameReport` de novo
   (mock de `findByMatchAndAccount` não-nulo); cache-miss percorre a cadeia completa e
   persiste; `match` inexistente lança erro claro; resumo maior que
   `MAX_SUMMARY_LENGTH` é truncado antes de persistir (o `analysis` completo, não).

**Commit:** `feat: AiCoachService (orquestra contexto + prompt + LLM + cache)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint/build limpos.
Reconferir a matemática do cache (nenhuma chamada à LLM em cache-hit) na revisão.

---

## Task 7 — `EmbedFactory.coachAnalysis` + wire no `NotificationService`

**Arquivos:**
- `apps/backend/src/discord/ui/embed-factory.ts` (modificado)
- `apps/backend/src/discord/ui/embed-factory.spec.ts` (modificado)
- `apps/backend/src/notifications/notification.service.ts` (modificado)
- `apps/backend/src/notifications/notification.service.spec.ts` (modificado)
- `apps/backend/src/notifications/notifications.module.ts` (modificado — importa
  `AiCoachModule`)

**Passos:**
1. `EmbedFactory.coachAnalysis(dto: CoachAnalysisDto): EmbedBuilder` — tom `Info`, título
   `🧠 Análise do Coach IA`, descrição = `dto.summary`, campos "❌ Erros"/"✅
   Acertos"/"➡ Próximos passos" com os arrays formatados como lista (`•` por linha; texto
   `"Nenhum destaque desta vez."` se o array vier vazio, para nunca deixar um campo do
   Discord em branco).
2. `NotificationService.notifyOne`: depois de enviar o embed estatístico com sucesso,
   tentar a análise de IA **em um try/catch próprio, aninhado, que nunca propaga**:
   ```ts
   try {
     const analysis = await this.aiCoach.analyzeMatch(matchId, riotAccountId);
     const coachEmbed = this.embeds.coachAnalysis(analysis);
     await discordUser.send({ embeds: [coachEmbed] });
   } catch (error) {
     this.logger.warn('Falha ao gerar/enviar análise de IA', 'NotificationService', {
       riotAccountId,
       matchId,
       error: error instanceof Error ? error.message : String(error),
     });
   }
   ```
   Importante: este try/catch fica DEPOIS do envio do embed estatístico ter sido
   confirmado, nunca antes — uma falha na IA não pode impedir a DM estatística de sair
   (mesma disciplina de isolamento da Fase 2B-Task 7, agora em duas camadas).
3. Testes: `notifyOne` envia os dois embeds em sucesso total; envia só o estatístico e
   loga warning quando `aiCoach.analyzeMatch` rejeita (teste negativo explícito, não só
   happy-path); `embed-factory.spec.ts` cobre `coachAnalysis` com arrays vazios e
   preenchidos.

**Commit:** `feat: EmbedFactory.coachAnalysis + NotificationService envia análise de IA`

**Critérios de aceite:** teste negativo de isolamento de falha da IA presente e
verificado; testes novos verdes; suíte completa verde; lint/build limpos; confirmar
ausência de ciclo de DI (`AiCoachModule` não importa `NotificationsModule`).

---

## Task 8 — `verify:coach` + verificação ao vivo + README + push/CI

**Arquivos:**
- `apps/backend/scripts/verify-ai-coach.ts` (novo)
- `apps/backend/package.json` (adiciona script `verify:coach`)
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Script `verify-ai-coach.ts`: recebe `matchId` e `riotAccountId` via CLI, chama
   `AiCoachService.analyzeMatch(matchId, riotAccountId)` diretamente e loga o DTO completo
   via `LoggerService` (mesmo padrão de `verify-post-game-report.ts` —
   `NestFactory.createApplicationContext`, `try/finally { app.close() }`).
2. Verificação ao vivo (eu, diretamente, não subagente) — requer `ANTHROPIC_API_KEY` real
   e `RIOT_API_KEY` válida (a atual expirou durante a Fase 2B, precisa ser regenerada):
   subir `pnpm start:dev` de verdade, disparar uma sincronização real, confirmar que a DM
   chega com os DOIS embeds (estatístico + análise de IA), rodar `verify:coach`
   diretamente contra o `matchId` importado para inspecionar o DTO completo, importar uma
   segunda partida da mesma conta e confirmar que a segunda análise referencia o
   `recentSummaries` da primeira (memória curta funcionando) e que rechamar
   `verify:coach` para a MESMA partida não gera uma nova chamada à Claude API (cache
   confirmado via log "análise já em cache" ou equivalente).
3. Atualizar `README.md` com uma seção "## AI Coach" descrevendo o fluxo contexto →
   prompt → Claude API → parsing defensivo → cache → embed → DM, e a limitação atual
   (sem memória longa, sem chat — Fase 5A).
4. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
5. Fechar ledger em `.superpowers/sdd/progress.md` com "FASE 3A COMPLETA" — este é o
   marco M2 do roadmap (MVP).

**Commit:** `docs: verify:coach + documenta AI Coach no README`

**Critérios de aceite:** verificação ao vivo confirmada (dois embeds na DM real, memória
curta funcionando na 2ª partida, cache confirmado na repetição); suíte completa verde;
lint/build limpos; CI verde após push.

---

## Contagem cumulativa de testes (autoconferida antes de despachar)

Base ao final da 2B: **185 unit + 19 integration/e2e**.

| Task | unit novos | unit acumulado | integration/e2e novos | int/e2e acumulado |
|---|---|---|---|---|
| 1 | +4 | 189 | +5 | 24 |
| 2 | +1 | 190 | 0 | 24 |
| 3 | +2 | 192 | 0 | 24 |
| 4 | +2 | 194 | 0 | 24 |
| 5 | +6 | 200 | 0 | 24 |
| 6 | +4 | 204 | 0 | 24 |
| 7 | +4 | 208 | 0 | 24 |
| 8 | 0 | 208 | 0 | 24 |

(Números "novos" são estimativas mínimas — cada implementer pode adicionar mais casos de
borda; o que importa é o total nunca *cair*.)
