# Canal de Notificações por Servidor

**Data:** 2026-07-09
**Depende de:** 2B (NotificationService) ✅, 3A (AI Coach) ✅
**Escopo:** pedido explícito do usuário, fora da ordem do roadmap — antecipa uma fatia
estreita da Fase 6A ("Configuração por servidor"). Não inclui o resto de 6A (amizades,
rankings, múltiplos canais por tipo de notificação, etc.), só o roteamento de destino
(DM vs. canal) da notificação de partida já existente.

## Objetivo

Hoje `NotificationService` sempre envia o relatório pós-partida + análise de IA por DM
direta. Um administrador de servidor deve poder rodar `/configurar-canal` apontando um
canal de texto do próprio servidor; a partir daí, partidas de qualquer membro vinculado
que tenha entrado pelo `/vincular` naquele servidor passam a ser postadas nesse canal em
vez de DM. Sem canal configurado, o comportamento atual (DM) continua exatamente igual.

## Decisões de arquitetura

- **Canal substitui a DM, não soma** (decisão do usuário). Um usuário só tem uma DM ou um
  canal como destino por notificação, nunca os dois — evita duplicar spam quando o
  servidor já centraliza os relatórios num canal.
- **Só administradores configuram** (decisão do usuário). `/configurar-canal` usa
  `SlashCommandBuilder.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)`,
  mesmo mecanismo nativo do Discord usado por outros bots — não reinventamos um sistema de
  permissões próprio.
- **`User.guildId` capturado no momento do `/vincular`**, não inferido depois. Um usuário
  pode estar em vários servidores com o bot, mas o modelo atual já assume "no máximo 1
  RiotAccount ativa por User" (invariante da Fase 1D) — estender esse mesmo raciocínio
  simples: 1 guild "dona" da notificação por User, a última em que ele rodou `/vincular`.
  Motivo: o Discord não expõe uma lista de "todos os servidores em comum entre bot e
  usuário" sem escopo OAuth adicional; capturar no ato do comando é a única informação que
  já temos de graça, sem pedir permissões novas.
- **`GuildConfig` como model próprio, não campo solto em outra tabela.** Guarda
  `guildId` (único) + `notificationChannelId` (nullable — guild sem config nenhuma ainda).
  Cresce naturalmente quando 6A trouxer mais configurações por servidor, sem precisar de
  outra migration disruptiva.
- **Canal selecionado via `addChannelOption`, não digitado como string.** O Discord já
  oferece um seletor nativo de canais nos comandos slash — pedir o ID via texto seria pior
  UX e mais propenso a erro (usuário cola ID errado, formato errado). `addChannelTypes`
  restringe a apenas canais de texto.
- **Sem fallback silencioso se o canal configurado for deletado/inacessível.** Se
  `client.channels.fetch` falhar para o canal salvo, cai no mesmo tratamento de erro já
  existente (log de warning, notificação pulada) — YAGNI até haver um caso real que peça
  fallback para DM nesse cenário específico.

## Restrições globais (lembrete)

TypeScript estrito, nunca `any`; nunca `console.log`; nunca Prisma fora de repositórios;
toda entidade com `createdAt`/`updatedAt`/soft delete; nunca acessar a Riot API fora do
Gateway (não se aplica aqui, mas segue valendo pro resto do código tocado).

---

## Task 1 — Schema `User.guildId` + `GuildConfig` + `GuildConfigRepository`

**Arquivos:**
- `apps/backend/prisma/schema.prisma` (campo `guildId` em `User`; novo model `GuildConfig`)
- `apps/backend/prisma/migrations/.../migration.sql`
- `apps/backend/src/guild-config/guild-config.repository.ts` (novo)
- `apps/backend/src/guild-config/guild-config.repository.spec.ts` (novo)
- `apps/backend/src/guild-config/guild-config.module.ts` (novo, não-global)
- `apps/backend/test/guild-config/guild-config.repository.int-spec.ts` (novo)
- `apps/backend/src/users/user.repository.ts` (modificado)
- `apps/backend/src/users/user.repository.spec.ts` (modificado)

**Passos:**
1. `User` ganha `guildId String?` (nullable — usuários já vinculados antes desta feature
   não têm essa informação).
2. Novo model:
   ```prisma
   model GuildConfig {
     id                    String    @id @default(uuid())
     guildId               String    @unique
     notificationChannelId String?
     createdAt             DateTime  @default(now())
     updatedAt             DateTime  @updatedAt
     deletedAt             DateTime?

     @@index([deletedAt])
   }
   ```
3. `GuildConfigRepository`:
   ```ts
   findByGuildId(guildId: string): Promise<GuildConfig | null> {
     return this.prisma.guildConfig.findFirst({ where: { guildId, deletedAt: null } });
   }

   upsertNotificationChannel(guildId: string, channelId: string): Promise<GuildConfig> {
     return this.prisma.guildConfig.upsert({
       where: { guildId },
       create: { guildId, notificationChannelId: channelId },
       update: { notificationChannelId: channelId },
     });
   }
   ```
4. `UserRepository`: estender `create` para aceitar `guildId?: string` opcional; novo
   método `updateGuildId(id: string, guildId: string): Promise<User>`.
5. Testes unit (mock Prisma, padrão `as unknown as PrismaService`) + integration (Postgres
   real): `upsertNotificationChannel` cria na primeira chamada e atualiza na segunda para o
   mesmo `guildId` (não duplica linha, `@@unique` respeitado); `findByGuildId` retorna
   `null` quando não existe.

**Commit:** `feat: schema GuildConfig + User.guildId + GuildConfigRepository`

**Critérios de aceite:** migration aplicada sem erro; testes novos (unit + integration)
verdes; suíte completa verde; lint limpo.

---

## Task 2 — Capturar `guildId` no `/vincular`

**Arquivos:**
- `apps/backend/src/account-linking/account-linking.service.ts` (modificado)
- `apps/backend/src/account-linking/account-linking.service.spec.ts` (modificado)
- `apps/backend/src/discord/commands/vincular.command.ts` (modificado)
- `apps/backend/src/discord/commands/vincular.command.spec.ts` (modificado)

**Passos:**
1. `AccountLinkingService.linkAccount` ganha um parâmetro `guildId: string | null` (o
   `interaction.guildId` do discord.js é `string | null` — comandos podem, em teoria, ser
   invocados em contexto de DM). Ao criar ou reaproveitar o `User`, se `guildId` não for
   `null`, persistir/atualizar `user.guildId` para o valor mais recente (sempre a última
   guild onde o usuário rodou `/vincular`).
2. `VincularCommand.execute` passa `interaction.guildId` para `linkAccount`.
3. Testes: `linkAccount` com `guildId` definido persiste no `User` (criação e
   atualização de usuário já existente); `guildId: null` não sobrescreve um valor já
   salvo anteriormente (não faz sentido apagar a guild "dona" porque o comando rodou numa
   DM).

**Commit:** `feat: captura guildId no momento do /vincular`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint limpo. Nenhum
outro comportamento de `/vincular` muda (mensagens de erro, fluxo de re-vinculação).

---

## Task 3 — Comando `/configurar-canal`

**Arquivos:**
- `apps/backend/src/discord/commands/configurar-canal.command.ts` (novo)
- `apps/backend/src/discord/commands/configurar-canal.command.spec.ts` (novo)
- `apps/backend/src/discord/discord.module.ts` (modificado — registra o novo comando,
  importa `GuildConfigModule`)

**Passos:**
1. `ConfigurarCanalCommand`:
   ```ts
   readonly definition = new SlashCommandBuilder()
     .setName('configurar-canal')
     .setDescription('Define o canal onde os relatórios pós-partida serão enviados')
     .addChannelOption((opt) =>
       opt
         .setName('canal')
         .setDescription('Canal de texto para as notificações de partida')
         .setRequired(true)
         .addChannelTypes(ChannelType.GuildText),
     )
     .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
     .toJSON();
   ```
2. `execute`: `interaction.guildId` deve existir (comando só faz sentido em servidor — se
   por algum motivo vier `null`, responder com erro amigável em vez de crashar).
   `interaction.options.getChannel('canal', true).id` vira o `channelId` salvo via
   `GuildConfigRepository.upsertNotificationChannel(guildId, channelId)`. Responder com
   embed de sucesso confirmando o canal escolhido (mencionar o canal via `<#channelId>`).
3. Registrar no `SLASH_COMMANDS` factory de `discord.module.ts`, junto dos outros 3
   comandos existentes.
4. Testes: sucesso salva e responde corretamente; `guildId` nulo retorna erro amigável sem
   lançar exceção.

**Commit:** `feat: comando /configurar-canal (admin define canal de notificações)`

**Critérios de aceite:** testes novos verdes; suíte completa verde; lint/build limpos
(build confirma que `GuildConfigModule` está corretamente importado em `DiscordModule`
sem ciclo de DI).

---

## Task 4 — `NotificationService` roteia canal vs. DM

**Arquivos:**
- `apps/backend/src/notifications/notification.service.ts` (modificado)
- `apps/backend/src/notifications/notification.service.spec.ts` (modificado)
- `apps/backend/src/notifications/notifications.module.ts` (modificado — importa
  `GuildConfigModule`)

**Passos:**
1. Novo método privado `resolveTarget(user: User): Promise<TextBasedChannel | DiscordUser | null>`:
   - Se `user.guildId` for `null`, retorna `client.users.fetch(user.discordId)` (DM, igual
     hoje).
   - Se `user.guildId` existir, busca `GuildConfigRepository.findByGuildId(user.guildId)`.
     Sem config ou sem `notificationChannelId`, cai no mesmo caminho de DM.
   - Com `notificationChannelId` configurado, busca via `client.channels.fetch(...)`. Se o
     canal existir e for `isTextBased()`, retorna o canal. Caso contrário (deletado,
     tipo errado), cai para DM — mais seguro que silenciosamente não notificar ninguém por
     causa de uma config obsoleta.
2. `notifyOne` usa o mesmo `target` resolvido uma única vez para os dois `send()` (embed
   estatístico e embed de IA) — ambos vão para o mesmo destino, nunca um pra DM e outro
   pro canal.
3. Testes: usuário sem `guildId` → DM (comportamento atual, não deve quebrar); usuário com
   `guildId` mas sem `GuildConfig` → DM; usuário com `guildId` e canal configurado → ambos
   os embeds vão para o canal, não para DM (`client.users.fetch` nunca chamado nesse
   caso); canal configurado mas `channels.fetch` retorna canal não-textual ou `null` → cai
   para DM.

**Commit:** `feat: NotificationService envia para canal do servidor quando configurado`

**Critérios de aceite:** teste de regressão explícito confirmando que usuários sem
`guildId`/sem config continuam recebendo por DM exatamente como antes (não quebra
Fases 2B/3A); testes novos verdes; suíte completa verde; lint/build limpos; confirmar
ausência de ciclo de DI.

---

## Task 5 — Verificação ao vivo + README + push/CI

**Arquivos:**
- `README.md` (seção nova)
- `.superpowers/sdd/progress.md` (ledger, git-ignored)

**Passos:**
1. Verificação ao vivo (eu, diretamente): usuário adiciona o bot a um servidor de teste
   (ou usa o já existente), roda `/configurar-canal` apontando um canal de texto, roda
   `/vincular` novamente nesse servidor (para capturar o `guildId` atualizado), dispara uma
   sincronização real e confirma que os dois embeds (estatístico + IA) chegam no canal
   configurado, não mais por DM.
2. Atualizar `README.md` com uma seção "## Canal de notificações" descrevendo o comando
   `/configurar-canal`, quem pode usá-lo, e o comportamento de fallback para DM.
3. Commit final, `git push origin main` (pedir confirmação antes), conferir CI verde.
4. Fechar ledger com resumo da feature.

**Commit:** `docs: documenta /configurar-canal no README`

**Critérios de aceite:** verificação ao vivo confirmada (mensagens chegando no canal
certo); suíte completa verde; lint/build limpos; CI verde após push.
