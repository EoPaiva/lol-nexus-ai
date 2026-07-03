# Fase 1D — Vinculação de Conta: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans para implementar este plano task-by-task. Steps usam checkbox (`- [ ]`) syntax para tracking.

**Goal:** Entregar o fluxo `/vincular` (Discord) → Riot ID → PUUID (via `RiotGatewayService`) → persistência → `/perfil` — a Milestone M1 do roadmap ("usuário vincula conta Riot e vê o perfil no Discord"). Esta é a primeira feature de usuário final do projeto; tudo antes disso foi infraestrutura.

**Decisão de arquitetura resolvida nesta fase (achado #1 da revisão final da Fase 1A):** soft-delete (`deletedAt`) combinado com `@unique` em `User.discordId` e `RiotAccount.puuid` cria um risco de colisão — se uma linha é soft-deletada e alguém tenta se cadastrar de novo com o mesmo `discordId`/`puuid`, o constraint único do Postgres barra mesmo a linha antiga estando logicamente apagada. **Resolução:** `softDelete()` passa a "tombstonear" a chave natural (`discordId`/`puuid` viram `deleted:<id>:<valorOriginal>`) atomicamente com `deletedAt`, na mesma escrita. Isso preserva `@unique` como está em `schema.prisma` (sem índice parcial via SQL manual, sem drift entre schema e banco, sem perder o mapeamento de erro `P2002` do Prisma) e libera o valor real para um novo vínculo. `UserRepository.softDelete` existe desde a Fase 1A mas não tem nenhum consumidor ainda — corrigi-lo agora é seguro.

**Architecture:** `RiotAccountsModule` (não-global, como `UsersModule`) expõe `RiotAccountRepository` (Repository Pattern, mesmo padrão do `UserRepository`). `AccountLinkingModule` compõe `AccountLinkingService` — o único orquestrador do fluxo de vinculação, consumindo `UserRepository`, `RiotAccountRepository` e `RiotGatewayService` (global, da Fase 1C). `DiscordModule` importa `AccountLinkingModule` e ganha dois novos slash commands: `VincularCommand` e `PerfilCommand`, registrados no array `SLASH_COMMANDS` ao lado do `PingCommand` existente.

**Invariante de negócio (MVP, YAGNI):** no máximo uma `RiotAccount` ativa por `User` por vez. Rodar `/vincular` de novo soft-deleta o vínculo ativo anterior (se houver) e cria um novo. Não há `/desvincular` nesta fase (fora do escopo do roadmap para 1D) nem suporte a múltiplas contas simultâneas por usuário — isso pode vir em uma fase futura se o produto pedir.

**Lição já aprendida neste projeto (bug real da Fase 1B):** o bot já falhou ao vivo com "O aplicativo não respondeu" por um processo backend morto — mas o mesmo sintoma acontece se uma interação não for respondida (ack) dentro de ~3s do Discord. `RiotGatewayService.getAccountByRiotId` pode levar mais que isso (rate limiter aguardando janela, retries com backoff). **`VincularCommand` é obrigado a usar `interaction.deferReply()` antes de chamar o Gateway, e `interaction.editReply()` no final** — não usar `interaction.reply()` direto como o `/ping` faz.

**Tech Stack:** tudo das Fases 1A/1B/1C. Nenhuma dependência nova.

## Global Constraints

- Nunca `any`; nunca `console.log`; nunca `process.env` fora de `src/config/`; nunca Prisma fora de repositórios; nunca Riot API fora de `RiotGatewayService`.
- Testes unitários co-locados `src/**/*.spec.ts`; integração/e2e em `test/`.
- Raiz do repositório: `C:\Users\mpaii\Documents\Claude\Nexus IA`, branch `main`, remote `origin`.
- Estado herdado: 75 testes unitários + 8 integração/e2e verdes, lint/build limpos, CI verde, bot Discord conectado, `RiotGatewayService` verificado ao vivo (Fase 1C).
- Docker (Postgres + Redis) deve estar de pé antes de qualquer task com testes de integração — verificar com `docker compose ps` antes de despachar.
- `RIOT_API_KEY` no `.env` expira a cada 24h — reconfirmar validade antes da verificação ao vivo da Task 8.

---

### Task 1: Corrigir UserRepository.softDelete (tombstone) — fecha o achado #1 da Fase 1A

**Files:**
- Modify: `apps/backend/src/users/user.repository.ts`
- Test: `apps/backend/src/users/user.repository.spec.ts` (criar — hoje só existe cobertura via integração)

**Interfaces:**
- Modifica o comportamento de `UserRepository.softDelete(id)`: além de setar `deletedAt`, reescreve `discordId` para `` `deleted:${id}:${discordId original}` ``. Assinatura pública não muda.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/users/user.repository.spec.ts`:

```ts
import { PrismaService } from '../prisma/prisma.service';
import { UserRepository } from './user.repository';

describe('UserRepository', () => {
  const makePrisma = (findUnique: jest.Mock, update: jest.Mock): PrismaService =>
    ({ user: { findUniqueOrThrow: findUnique, update } }) as unknown as PrismaService;

  it('softDelete tombstona o discordId original junto com deletedAt', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 'u1', discordId: '123456789' });
    const update = jest.fn().mockResolvedValue({ id: 'u1' });
    const repo = new UserRepository(makePrisma(findUnique, update));

    await repo.softDelete('u1');

    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { deletedAt: expect.any(Date), discordId: 'deleted:u1:123456789' },
    });
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- user.repository`
Esperado: FAIL — `softDelete` atual não lê o registro nem tombstona o `discordId`.

- [ ] **Step 3: Implementar**

Substituir `softDelete` em `apps/backend/src/users/user.repository.ts`:

```ts
async softDelete(id: string): Promise<User> {
  const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
  return this.prisma.user.update({
    where: { id },
    data: { deletedAt: new Date(), discordId: `deleted:${id}:${current.discordId}` },
  });
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (76: 75 anteriores + 1 novo).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8, sem mudança de comportamento observável de fora).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/users
git commit -m "fix: UserRepository.softDelete tombstona discordId (fecha achado #1 da revisao 1A)"
```

---

### Task 2: RiotAccountRepository + RiotAccountsModule

**Files:**
- Create: `apps/backend/src/riot-accounts/riot-account.repository.ts`, `apps/backend/src/riot-accounts/riot-accounts.module.ts`
- Test: `apps/backend/src/riot-accounts/riot-account.repository.spec.ts`
- Integration test: `apps/backend/test/riot-accounts/riot-account.repository.int-spec.ts` (mesmo padrão de `test/users/user.repository.int-spec.ts` — roda contra o Postgres real do Docker)

**Interfaces:**
- Consumes: `PrismaService` (Fase 1A).
- Produces: `RiotAccountRepository` com `create(data: { userId: string; puuid: string; gameName: string; tagLine: string; region: Region }): Promise<RiotAccount>`, `findActiveByPuuid(puuid): Promise<RiotAccount | null>`, `findActiveByUserId(userId): Promise<RiotAccount | null>`, `softDelete(id): Promise<RiotAccount>` (tombstona `puuid`, mesmo padrão da Task 1). `RiotAccountsModule` (não-global) exporta só `RiotAccountRepository`.

- [ ] **Step 1: Escrever o teste unitário (deve falhar)**

Criar `apps/backend/src/riot-accounts/riot-account.repository.spec.ts`:

```ts
import { Region } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RiotAccountRepository } from './riot-account.repository';

describe('RiotAccountRepository', () => {
  const makePrisma = (overrides: Partial<Record<'create' | 'findFirst' | 'findUniqueOrThrow' | 'update', jest.Mock>>): PrismaService =>
    ({ riotAccount: { create: jest.fn(), findFirst: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn(), ...overrides } }) as unknown as PrismaService;

  it('create delega para prisma.riotAccount.create', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'ra1' });
    const repo = new RiotAccountRepository(makePrisma({ create }));

    await repo.create({ userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1 });

    expect(create).toHaveBeenCalledWith({
      data: { userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1 },
    });
  });

  it('findActiveByPuuid filtra por deletedAt null', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new RiotAccountRepository(makePrisma({ findFirst }));

    await repo.findActiveByPuuid('p1');

    expect(findFirst).toHaveBeenCalledWith({ where: { puuid: 'p1', deletedAt: null } });
  });

  it('findActiveByUserId filtra por deletedAt null', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new RiotAccountRepository(makePrisma({ findFirst }));

    await repo.findActiveByUserId('u1');

    expect(findFirst).toHaveBeenCalledWith({ where: { userId: 'u1', deletedAt: null } });
  });

  it('softDelete tombstona o puuid original junto com deletedAt', async () => {
    const findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'ra1', puuid: 'p1' });
    const update = jest.fn().mockResolvedValue({ id: 'ra1' });
    const repo = new RiotAccountRepository(makePrisma({ findUniqueOrThrow, update }));

    await repo.softDelete('ra1');

    expect(update).toHaveBeenCalledWith({
      where: { id: 'ra1' },
      data: { deletedAt: expect.any(Date), puuid: 'deleted:ra1:p1' },
    });
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- riot-account.repository`
Esperado: FAIL — módulo inexistente.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/riot-accounts/riot-account.repository.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { Region, RiotAccount } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RiotAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { userId: string; puuid: string; gameName: string; tagLine: string; region: Region }): Promise<RiotAccount> {
    return this.prisma.riotAccount.create({ data });
  }

  findActiveByPuuid(puuid: string): Promise<RiotAccount | null> {
    return this.prisma.riotAccount.findFirst({ where: { puuid, deletedAt: null } });
  }

  findActiveByUserId(userId: string): Promise<RiotAccount | null> {
    return this.prisma.riotAccount.findFirst({ where: { userId, deletedAt: null } });
  }

  async softDelete(id: string): Promise<RiotAccount> {
    const current = await this.prisma.riotAccount.findUniqueOrThrow({ where: { id } });
    return this.prisma.riotAccount.update({
      where: { id },
      data: { deletedAt: new Date(), puuid: `deleted:${id}:${current.puuid}` },
    });
  }
}
```

Criar `apps/backend/src/riot-accounts/riot-accounts.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { RiotAccountRepository } from './riot-account.repository';

@Module({
  providers: [RiotAccountRepository],
  exports: [RiotAccountRepository],
})
export class RiotAccountsModule {}
```

- [ ] **Step 4: Escrever o teste de integração (contra Postgres real)**

Criar `apps/backend/test/riot-accounts/riot-account.repository.int-spec.ts` seguindo exatamente o padrão de `apps/backend/test/users/user.repository.int-spec.ts` (mesmo setup de `PrismaService` real, mesmo `afterEach` de limpeza). Casos mínimos:
- cria um `User` de suporte, depois `create()` um `RiotAccount` vinculado, confirma persistência.
- `findActiveByPuuid` retorna `null` depois de `softDelete`.
- `softDelete` seguido de um novo `create()` com o MESMO `puuid` original não viola o `@unique` (prova que o tombstoning resolve o achado #1).

- [ ] **Step 5: Rodar tudo**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (80: 76 + 4 novos).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (mais os novos testes de integração do repositório, se estiverem sob o runner de e2e — confirme em qual comando esse `test/` roda neste projeto, seguindo o padrão já estabelecido em `test/users/user.repository.int-spec.ts`).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/riot-accounts apps/backend/test/riot-accounts
git commit -m "feat: RiotAccountRepository e RiotAccountsModule (com tombstone no soft-delete)"
```

---

### Task 3: RiotAccountAlreadyLinkedError + AccountLinkingService.linkAccount

**Files:**
- Create: `apps/backend/src/account-linking/riot-account-already-linked.error.ts`, `apps/backend/src/account-linking/account-linking.service.ts`, `apps/backend/src/account-linking/account-linking.module.ts`
- Test: `apps/backend/src/account-linking/account-linking.service.spec.ts`

**Interfaces:**
- Consumes: `UserRepository` (Fase 1A), `RiotAccountRepository` (Task 2), `RiotGatewayService` (Fase 1C, global).
- Produces: `RiotAccountAlreadyLinkedError extends Error`; `AccountLinkingService.linkAccount(discordId, gameName, tagLine, region): Promise<RiotAccount>` — cria o `User` se não existir; busca a conta na Riot via Gateway; se o `puuid` já pertence a outro usuário ativo, lança `RiotAccountAlreadyLinkedError`; se o usuário já tem uma conta ativa diferente, soft-deleta a antiga antes de criar a nova; se já é exatamente a mesma conta, retorna sem duplicar. `AccountLinkingModule` (não-global) importa `UsersModule` e `RiotAccountsModule`, exporta `AccountLinkingService`.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/account-linking/account-linking.service.spec.ts`:

```ts
import { Region } from '@prisma/client';
import { AccountLinkingService } from './account-linking.service';
import { RiotAccountAlreadyLinkedError } from './riot-account-already-linked.error';

describe('AccountLinkingService.linkAccount', () => {
  let users: { findByDiscordId: jest.Mock; create: jest.Mock };
  let riotAccounts: { findActiveByPuuid: jest.Mock; findActiveByUserId: jest.Mock; create: jest.Mock; softDelete: jest.Mock };
  let riotGateway: { getAccountByRiotId: jest.Mock };
  let service: AccountLinkingService;

  beforeEach(() => {
    users = { findByDiscordId: jest.fn(), create: jest.fn() };
    riotAccounts = { findActiveByPuuid: jest.fn(), findActiveByUserId: jest.fn(), create: jest.fn(), softDelete: jest.fn() };
    riotGateway = { getAccountByRiotId: jest.fn() };
    service = new AccountLinkingService(users as never, riotAccounts as never, riotGateway as never);
  });

  it('cria o usuario se ele nao existir, depois vincula a conta Riot', async () => {
    users.findByDiscordId.mockResolvedValue(null);
    users.create.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1', userId: 'u1', puuid: 'p1' });

    const result = await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(users.create).toHaveBeenCalledWith({ discordId: 'd1' });
    expect(riotGateway.getAccountByRiotId).toHaveBeenCalledWith('uPaiva', 'Paiva', 'BR1');
    expect(riotAccounts.create).toHaveBeenCalledWith({
      userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1,
    });
    expect(result).toEqual({ id: 'ra1', userId: 'u1', puuid: 'p1' });
  });

  it('reutiliza o usuario existente sem recria-lo', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1' });

    await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(users.create).not.toHaveBeenCalled();
  });

  it('lanca RiotAccountAlreadyLinkedError se o puuid ja pertence a outro usuario', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue({ id: 'ra-outro', userId: 'u2' });

    await expect(service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1')).rejects.toThrow(RiotAccountAlreadyLinkedError);
    expect(riotAccounts.create).not.toHaveBeenCalled();
  });

  it('soft-deleta o vinculo ativo anterior antes de criar um novo', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p-novo', gameName: 'Novo', tagLine: 'BR1' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue({ id: 'ra-antigo', puuid: 'p-antigo' });
    riotAccounts.create.mockResolvedValue({ id: 'ra-novo' });

    await service.linkAccount('d1', 'Novo', 'BR1', 'BR1');

    expect(riotAccounts.softDelete).toHaveBeenCalledWith('ra-antigo');
    expect(riotAccounts.create).toHaveBeenCalled();
  });

  it('nao duplica se o vinculo ativo ja e exatamente a mesma conta', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    const existing = { id: 'ra1', userId: 'u1', puuid: 'p1' };
    riotAccounts.findActiveByPuuid.mockResolvedValue(existing);
    riotAccounts.findActiveByUserId.mockResolvedValue(existing);

    const result = await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(riotAccounts.softDelete).not.toHaveBeenCalled();
    expect(riotAccounts.create).not.toHaveBeenCalled();
    expect(result).toBe(existing);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- account-linking`
Esperado: FAIL — módulos inexistentes.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/account-linking/riot-account-already-linked.error.ts`:

```ts
export class RiotAccountAlreadyLinkedError extends Error {
  constructor() {
    super('Esta conta Riot já está vinculada a outro usuário Discord.');
    this.name = 'RiotAccountAlreadyLinkedError';
  }
}
```

Criar `apps/backend/src/account-linking/account-linking.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { Region, RiotAccount } from '@prisma/client';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { RiotPlatformRegion } from '../riot/riot-region';
import { UserRepository } from '../users/user.repository';
import { RiotAccountAlreadyLinkedError } from './riot-account-already-linked.error';

@Injectable()
export class AccountLinkingService {
  constructor(
    private readonly users: UserRepository,
    private readonly riotAccounts: RiotAccountRepository,
    private readonly riotGateway: RiotGatewayService,
  ) {}

  async linkAccount(
    discordId: string,
    gameName: string,
    tagLine: string,
    region: RiotPlatformRegion,
  ): Promise<RiotAccount> {
    const user = (await this.users.findByDiscordId(discordId)) ?? (await this.users.create({ discordId }));
    const account = await this.riotGateway.getAccountByRiotId(gameName, tagLine, region);

    const existingOwner = await this.riotAccounts.findActiveByPuuid(account.puuid);
    if (existingOwner !== null && existingOwner.userId !== user.id) {
      throw new RiotAccountAlreadyLinkedError();
    }

    const currentActive = await this.riotAccounts.findActiveByUserId(user.id);
    if (currentActive !== null && currentActive.puuid === account.puuid) {
      return currentActive;
    }
    if (currentActive !== null) {
      await this.riotAccounts.softDelete(currentActive.id);
    }

    return this.riotAccounts.create({
      userId: user.id,
      puuid: account.puuid,
      gameName: account.gameName,
      tagLine: account.tagLine,
      region: Region[region],
    });
  }
}
```

Criar `apps/backend/src/account-linking/account-linking.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { UsersModule } from '../users/users.module';
import { AccountLinkingService } from './account-linking.service';

@Module({
  imports: [UsersModule, RiotAccountsModule],
  providers: [AccountLinkingService],
  exports: [AccountLinkingService],
})
export class AccountLinkingModule {}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (85: 80 + 5 novos).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/account-linking
git commit -m "feat: AccountLinkingService.linkAccount (orquestra User + RiotAccount + RiotGatewayService)"
```

---

### Task 4: AccountLinkingService.getProfile

**Files:**
- Modify: `apps/backend/src/account-linking/account-linking.service.ts`
- Test: `apps/backend/src/account-linking/account-linking.service.spec.ts` (adicionar um novo `describe`)

**Interfaces:**
- Produces: `AccountLinkingService.getProfile(discordId): Promise<RiotAccount | null>` — retorna a conta ativa do usuário, ou `null` se o usuário não existe ou não tem vínculo ativo. Consumido por `PerfilCommand` (Task 6).

- [ ] **Step 1: Escrever o teste (deve falhar)**

Adicionar a `apps/backend/src/account-linking/account-linking.service.spec.ts`:

```ts
describe('AccountLinkingService.getProfile', () => {
  it('retorna null se o usuario nao existe', async () => {
    const users = { findByDiscordId: jest.fn().mockResolvedValue(null) };
    const riotAccounts = { findActiveByUserId: jest.fn() };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBeNull();
    expect(riotAccounts.findActiveByUserId).not.toHaveBeenCalled();
  });

  it('retorna null se o usuario existe mas nao tem vinculo ativo', async () => {
    const users = { findByDiscordId: jest.fn().mockResolvedValue({ id: 'u1' }) };
    const riotAccounts = { findActiveByUserId: jest.fn().mockResolvedValue(null) };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBeNull();
  });

  it('retorna a conta ativa quando existe', async () => {
    const account = { id: 'ra1', gameName: 'uPaiva', tagLine: 'Paiva' };
    const users = { findByDiscordId: jest.fn().mockResolvedValue({ id: 'u1' }) };
    const riotAccounts = { findActiveByUserId: jest.fn().mockResolvedValue(account) };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBe(account);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- account-linking`
Esperado: FAIL — `getProfile` não existe.

- [ ] **Step 3: Implementar**

Adicionar a `AccountLinkingService`:

```ts
  async getProfile(discordId: string): Promise<RiotAccount | null> {
    const user = await this.users.findByDiscordId(discordId);
    if (user === null) {
      return null;
    }
    return this.riotAccounts.findActiveByUserId(user.id);
  }
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (88: 85 + 3 novos).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/account-linking
git commit -m "feat: AccountLinkingService.getProfile"
```

---

### Task 5: VincularCommand (slash command `/vincular`)

**Files:**
- Create: `apps/backend/src/discord/commands/vincular.command.ts`
- Test: `apps/backend/src/discord/commands/vincular.command.spec.ts`

**Interfaces:**
- Consumes: `AccountLinkingService` (Task 3), `EmbedFactory` (Fase 1B), `RIOT_PLATFORM_REGIONS`/`RiotPlatformRegion` (Fase 1C).
- Produces: `VincularCommand implements SlashCommand` — três opções obrigatórias (`nome`, `tag`, `regiao` com choices fixos das 11 regiões); **usa `deferReply()` antes de chamar o Gateway** (ver nota na intro do plano sobre o timeout de 3s do Discord); mapeia erros conhecidos (`RiotApiError` 404/outros, `RiotCircuitOpenError`, `RiotAccountAlreadyLinkedError`) para mensagens amigáveis via `editReply`.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/discord/commands/vincular.command.spec.ts`:

```ts
import { ChatInputCommandInteraction } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { RiotAccountAlreadyLinkedError } from '../../account-linking/riot-account-already-linked.error';
import { RiotApiError } from '../../riot/riot-api.error';
import { RiotCircuitOpenError } from '../../riot/riot-circuit-breaker.service';
import { EmbedFactory } from '../ui/embed-factory';
import { VincularCommand } from './vincular.command';

describe('VincularCommand', () => {
  const makeInteraction = (options: Record<string, string>): ChatInputCommandInteraction =>
    ({
      user: { id: 'd1' },
      options: { getString: (name: string) => options[name] },
      deferReply: jest.fn().mockResolvedValue(undefined),
      editReply: jest.fn().mockResolvedValue(undefined),
    }) as unknown as ChatInputCommandInteraction;

  it('defere a resposta antes de chamar o linking service', async () => {
    const linking = { linkAccount: jest.fn().mockResolvedValue({ gameName: 'uPaiva', tagLine: 'Paiva', region: 'BR1' }) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'uPaiva', tag: 'Paiva', regiao: 'BR1' });

    await command.execute(interaction);

    expect(interaction.deferReply).toHaveBeenCalled();
    expect(linking.linkAccount).toHaveBeenCalledWith('d1', 'uPaiva', 'Paiva', 'BR1');
    expect(interaction.editReply).toHaveBeenCalledWith(expect.objectContaining({ embeds: expect.any(Array) }));
  });

  it('mostra mensagem amigavel quando a conta Riot nao e encontrada (404)', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotApiError('nao encontrado', 404)) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = (interaction.editReply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/não encontramos/i);
  });

  it('mostra mensagem amigavel quando o circuito Riot esta aberto', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotCircuitOpenError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = (interaction.editReply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/indisponível/i);
  });

  it('mostra mensagem amigavel quando a conta ja esta vinculada a outro usuario', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotAccountAlreadyLinkedError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = (interaction.editReply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/já está vinculada/i);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- vincular.command`
Esperado: FAIL — módulo inexistente.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/discord/commands/vincular.command.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { RiotAccountAlreadyLinkedError } from '../../account-linking/riot-account-already-linked.error';
import { RiotApiError } from '../../riot/riot-api.error';
import { RiotCircuitOpenError } from '../../riot/riot-circuit-breaker.service';
import { RIOT_PLATFORM_REGIONS, RiotPlatformRegion } from '../../riot/riot-region';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class VincularCommand implements SlashCommand {
  constructor(
    private readonly accountLinking: AccountLinkingService,
    private readonly embeds: EmbedFactory,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('vincular')
    .setDescription('Vincula sua conta Riot ao seu Discord')
    .addStringOption((opt) => opt.setName('nome').setDescription('Nome de invocador (game name)').setRequired(true))
    .addStringOption((opt) => opt.setName('tag').setDescription('Tag (depois do #)').setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName('regiao')
        .setDescription('Região da conta')
        .setRequired(true)
        .addChoices(...RIOT_PLATFORM_REGIONS.map((region) => ({ name: region, value: region }))),
    )
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const gameName = interaction.options.getString('nome', true);
    const tagLine = interaction.options.getString('tag', true);
    const region = interaction.options.getString('regiao', true) as RiotPlatformRegion;

    await interaction.deferReply();

    try {
      const account = await this.accountLinking.linkAccount(interaction.user.id, gameName, tagLine, region);
      const embed = this.embeds.success(
        'Conta vinculada!',
        `${account.gameName}#${account.tagLine} (${account.region})`,
      );
      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      const embed = this.embeds.error('Não foi possível vincular', this.friendlyMessage(err));
      await interaction.editReply({ embeds: [embed] });
    }
  }

  private friendlyMessage(err: unknown): string {
    if (err instanceof RiotAccountAlreadyLinkedError) {
      return 'Esta conta Riot já está vinculada a outro usuário do Discord.';
    }
    if (err instanceof RiotCircuitOpenError) {
      return 'A Riot API está indisponível no momento. Tente novamente em alguns instantes.';
    }
    if (err instanceof RiotApiError && err.status === 404) {
      return 'Não encontramos essa conta Riot. Confira o nome, a tag e a região.';
    }
    return 'Algo deu errado ao vincular sua conta. Tente novamente.';
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (92: 88 + 4 novos).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/discord/commands/vincular.command.ts apps/backend/src/discord/commands/vincular.command.spec.ts
git commit -m "feat: VincularCommand (/vincular com deferReply e mapeamento de erros amigavel)"
```

---

### Task 6: PerfilCommand (slash command `/perfil`)

**Files:**
- Create: `apps/backend/src/discord/commands/perfil.command.ts`
- Test: `apps/backend/src/discord/commands/perfil.command.spec.ts`

**Interfaces:**
- Consumes: `AccountLinkingService.getProfile` (Task 4), `EmbedFactory`.
- Produces: `PerfilCommand implements SlashCommand` — sem opções; responde com embed do perfil vinculado, ou mensagem orientando a usar `/vincular` se não houver vínculo.

- [ ] **Step 1: Escrever o teste (deve falhar)**

Criar `apps/backend/src/discord/commands/perfil.command.spec.ts`:

```ts
import { ChatInputCommandInteraction } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { EmbedFactory } from '../ui/embed-factory';
import { PerfilCommand } from './perfil.command';

describe('PerfilCommand', () => {
  const makeInteraction = (): ChatInputCommandInteraction =>
    ({ user: { id: 'd1' }, reply: jest.fn().mockResolvedValue(undefined) }) as unknown as ChatInputCommandInteraction;

  it('mostra o perfil vinculado quando existe', async () => {
    const linking = { getProfile: jest.fn().mockResolvedValue({ gameName: 'uPaiva', tagLine: 'Paiva', region: 'BR1' }) };
    const command = new PerfilCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction();

    await command.execute(interaction);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/uPaiva#Paiva/);
  });

  it('orienta a usar /vincular quando nao ha perfil', async () => {
    const linking = { getProfile: jest.fn().mockResolvedValue(null) };
    const command = new PerfilCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction();

    await command.execute(interaction);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/\/vincular/);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Rodar: `pnpm --filter @lol-nexus/backend test -- perfil.command`
Esperado: FAIL — módulo inexistente.

- [ ] **Step 3: Implementar**

Criar `apps/backend/src/discord/commands/perfil.command.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AccountLinkingService } from '../../account-linking/account-linking.service';
import { EmbedFactory } from '../ui/embed-factory';
import { SlashCommand } from './slash-command.interface';

@Injectable()
export class PerfilCommand implements SlashCommand {
  constructor(
    private readonly accountLinking: AccountLinkingService,
    private readonly embeds: EmbedFactory,
  ) {}

  readonly definition = new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Mostra sua conta Riot vinculada')
    .toJSON();

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const account = await this.accountLinking.getProfile(interaction.user.id);

    const embed =
      account === null
        ? this.embeds.info('Nenhuma conta vinculada', 'Use /vincular para conectar sua conta Riot.')
        : this.embeds.info('Perfil', `${account.gameName}#${account.tagLine} (${account.region})`);

    await interaction.reply({ embeds: [embed] });
  }
}
```

- [ ] **Step 4: Rodar testes e lint**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (94: 92 + 2 novos).
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/discord/commands/perfil.command.ts apps/backend/src/discord/commands/perfil.command.spec.ts
git commit -m "feat: PerfilCommand (/perfil basico)"
```

---

### Task 7: Wire — DiscordModule + AppModule

**Files:**
- Modify: `apps/backend/src/discord/discord.module.ts`, `apps/backend/src/app.module.ts`

**Interfaces:**
- `DiscordModule` passa a importar `AccountLinkingModule` (Task 3) e registra `VincularCommand`/`PerfilCommand` no array `SLASH_COMMANDS`, ao lado do `PingCommand` existente.

- [ ] **Step 1: Modificar DiscordModule**

Editar `apps/backend/src/discord/discord.module.ts` — adicionar `imports: [AccountLinkingModule]`, registrar `VincularCommand` e `PerfilCommand` como providers, e incluí-los na `useFactory`/`inject` do provider `SLASH_COMMANDS`:

```ts
{
  provide: SLASH_COMMANDS,
  useFactory: (ping: PingCommand, vincular: VincularCommand, perfil: PerfilCommand) => [ping, vincular, perfil],
  inject: [PingCommand, VincularCommand, PerfilCommand],
},
```

Preservar tudo que já existe (`DISCORD_CLIENT`, `EmbedFactory`, `CommandRegistryService`, `CommandDeployerService`, `InteractionHandlerService`, `DiscordClientService`, exports).

- [ ] **Step 2: Confirmar AppModule**

`apps/backend/src/app.module.ts` não precisa de nova entrada no array `imports` — `AccountLinkingModule` só é consumido internamente por `DiscordModule` (não é `@Global()`, então precisa estar nos `imports` do `DiscordModule`, não do `AppModule`). Apenas confirme que nada quebrou.

- [ ] **Step 3: Rodar tudo**

Rodar: `pnpm --filter @lol-nexus/backend test` → PASS (94, sem novos testes nesta task — é só wiring).
Rodar: `pnpm --filter @lol-nexus/backend test:e2e` → PASS (8).
Rodar: `pnpm --filter @lol-nexus/backend build` → sem erros.
Rodar: `pnpm --filter @lol-nexus/backend lint` → sem erros.

- [ ] **Step 4: Commit**

```bash
git add apps/backend/src/discord/discord.module.ts
git commit -m "feat: registra VincularCommand e PerfilCommand no DiscordModule"
```

---

### Task 8: Verificação ao vivo + README + push/CI

**Files:**
- Modify: `README.md` (se necessário, documentar os novos comandos)

**Interfaces:** nenhuma nova — task de verificação e publicação.

- [ ] **Step 1: Confirmar Docker de pé**

`docker compose ps` (Postgres + Redis `healthy`).

- [ ] **Step 2: Confirmar RIOT_API_KEY válida**

Perguntar ao usuário se a chave no `.env` ainda é válida (expira a cada 24h) — se não, pedir uma nova.

- [ ] **Step 3: Subir o backend e testar ao vivo no Discord real**

Rodar `pnpm --filter @lol-nexus/backend start:dev` em background, confirmar boot limpo e comandos registrados (globais, já que `DISCORD_GUILD_ID` está vazio — pode levar até 1h para propagar globalmente, ou usar um servidor de teste com `DISCORD_GUILD_ID` setado para registro instantâneo, se disponível).

No Discord real:
1. Rodar `/vincular` com um Riot ID válido (ex.: o mesmo `uPaiva#Paiva` BR1 já confirmado no smoke test da Fase 1C) e confirmar que a resposta chega (via `deferReply`/`editReply`) com o embed de sucesso.
2. Rodar `/perfil` e confirmar que mostra a conta recém-vinculada.
3. Rodar `/vincular` de novo com um Riot ID diferente e confirmar que substitui o vínculo anterior (checar `/perfil` de novo).
4. (Opcional, se houver uma segunda conta Riot de teste) confirmar que tentar vincular uma conta já vinculada a OUTRO usuário Discord retorna a mensagem de erro esperada.

- [ ] **Step 4: Atualizar README se necessário**

Adicionar uma linha breve sobre os comandos `/vincular` e `/perfil` na seção de comandos do Discord, se o README já tiver uma.

- [ ] **Step 5: Push e CI**

```bash
git add README.md  # se modificado
git commit -m "docs: documenta /vincular e /perfil no README" # se houver mudanca
git push origin main
```

Confirmar CI verde: `gh run watch $(gh run list --limit 1 --json databaseId --jq '.[0].databaseId') --exit-status`

---

## Critérios de aceite da Fase 1D

- 94 testes unitários + testes de integração do `RiotAccountRepository` verdes; lint e build limpos; CI verde no remote.
- Achado #1 da revisão final da Fase 1A (soft-delete + `@unique` colidindo) fechado via tombstoning em `UserRepository.softDelete` e `RiotAccountRepository.softDelete`.
- `/vincular` funciona ao vivo: usa `deferReply`, encontra a conta via `RiotGatewayService`, persiste, e lida com os casos de erro (conta não encontrada, circuito aberto, já vinculada a outro usuário) sem deixar a interação sem resposta.
- `/perfil` funciona ao vivo, mostrando a conta vinculada ou orientando a usar `/vincular`.
- No máximo uma `RiotAccount` ativa por `User` — rodar `/vincular` de novo substitui o vínculo anterior.
- **Milestone M1 do roadmap atingida:** "usuário vincula conta Riot e vê o perfil no Discord."

**Próximo plano:** `2A — Sincronização de partidas` (filas BullMQ, scheduler com cooldown, match discovery sem duplicatas, importer) — depende de 1D (este plano).
