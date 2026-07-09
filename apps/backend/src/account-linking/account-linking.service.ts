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
    guildId: string | null = null,
  ): Promise<RiotAccount> {
    const existingUser = await this.users.findByDiscordId(discordId);
    const user = existingUser ?? (await this.users.create({ discordId, ...(guildId !== null && { guildId }) }));

    // If user already existed and guildId differs, update it
    if (existingUser !== null && guildId !== null && existingUser.guildId !== guildId) {
      await this.users.updateGuildId(user.id, guildId);
    }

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

  async getProfile(discordId: string): Promise<RiotAccount | null> {
    const user = await this.users.findByDiscordId(discordId);
    if (user === null) {
      return null;
    }
    return this.riotAccounts.findActiveByUserId(user.id);
  }
}
