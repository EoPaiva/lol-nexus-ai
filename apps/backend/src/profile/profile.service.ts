import { Injectable } from '@nestjs/common';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { toMatchHistoryEntry } from './profile.mapper';
import { buildPlayerProfile, type PlayerProfileDto } from './profile-engine';

export const PROFILE_HISTORY_LIMIT = 200;

@Injectable()
export class ProfileService {
  constructor(private readonly matchParticipants: MatchParticipantRepository) {}

  async buildProfile(riotAccountId: string): Promise<PlayerProfileDto> {
    const rows = await this.matchParticipants.findHistoryByRiotAccountId(riotAccountId, PROFILE_HISTORY_LIMIT);
    const entries = rows.map(toMatchHistoryEntry);
    return buildPlayerProfile(entries);
  }
}
