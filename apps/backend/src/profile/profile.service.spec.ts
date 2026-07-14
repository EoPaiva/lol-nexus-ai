import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { ProfileService, PROFILE_HISTORY_LIMIT } from './profile.service';

describe('ProfileService', () => {
  const makeMatchParticipantRepository = (
    findHistoryByRiotAccountId?: jest.Mock,
  ): MatchParticipantRepository =>
    ({
      findHistoryByRiotAccountId: findHistoryByRiotAccountId ?? jest.fn().mockResolvedValue([]),
    }) as unknown as MatchParticipantRepository;

  describe('buildProfile', () => {
    it('chama findHistoryByRiotAccountId com o riotAccountId recebido e PROFILE_HISTORY_LIMIT', async () => {
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([]);
      const service = new ProfileService(makeMatchParticipantRepository(findHistoryByRiotAccountId));

      await service.buildProfile('riot-account-1');

      expect(findHistoryByRiotAccountId).toHaveBeenCalledWith('riot-account-1', PROFILE_HISTORY_LIMIT);
    });

    it('historico vazio produz hasEnoughData false propagado do ProfileEngine', async () => {
      const service = new ProfileService(makeMatchParticipantRepository());

      const result = await service.buildProfile('riot-account-1');

      expect(result).toEqual({
        hasEnoughData: false,
        global: null,
        byChampion: [],
        byLane: [],
        byQueue: [],
      });
    });
  });
});
