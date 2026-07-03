import { RiotMatchDto } from '../riot/riot-gateway.dto';
import { mapRiotMatch } from './match-import.mapper';

describe('mapRiotMatch', () => {
  const createMockRiotMatchDto = (): RiotMatchDto => ({
    metadata: {
      matchId: 'match-123',
      participants: ['puuid-1', 'puuid-2', 'puuid-3'],
    },
    info: {
      queueId: 420,
      gameCreation: 1719072000000, // epoch milliseconds
      gameDuration: 1825, // seconds
      gameVersion: '14.12.1.9999',
      participants: [
        {
          puuid: 'puuid-1',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          individualPosition: 'MIDDLE',
          win: true,
          kills: 10,
          deaths: 2,
          assists: 15,
          totalMinionsKilled: 250,
          neutralMinionsKilled: 5,
          goldEarned: 12500,
          visionScore: 42,
          totalDamageDealtToChampions: 18000,
        },
        {
          puuid: 'puuid-2',
          championId: 2,
          championName: 'Olaf',
          teamId: 100,
          individualPosition: 'TOP',
          win: true,
          kills: 5,
          deaths: 3,
          assists: 8,
          totalMinionsKilled: 180,
          neutralMinionsKilled: 8,
          goldEarned: 11000,
          visionScore: 25,
          totalDamageDealtToChampions: 15000,
        },
        {
          puuid: 'puuid-3',
          championId: 3,
          championName: 'Alistar',
          teamId: 200,
          individualPosition: 'SUPPORT',
          win: false,
          kills: 2,
          deaths: 8,
          assists: 5,
          totalMinionsKilled: 25,
          neutralMinionsKilled: 1,
          goldEarned: 4500,
          visionScore: 78,
          totalDamageDealtToChampions: 3000,
        },
      ],
    },
  });

  it('maps RiotMatchDto to match + participants structure', () => {
    const dto = createMockRiotMatchDto();
    const resolveRiotAccountId = (puuid: string) => {
      if (puuid === 'puuid-1') return 'ra-1';
      if (puuid === 'puuid-2') return 'ra-2';
      return null; // puuid-3 has no linked account
    };

    const result = mapRiotMatch(dto, resolveRiotAccountId);

    expect(result).toHaveProperty('match');
    expect(result).toHaveProperty('participants');
  });

  it('extracts match metadata correctly', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => null);

    expect(result.match.id).toBe('match-123');
    expect(result.match.queueId).toBe(420);
    expect(result.match.gameVersion).toBe('14.12.1.9999');
    expect(result.match.gameDuration).toBe(1825);
    expect(result.match.rawData).toEqual(dto);
  });

  it('converts gameCreation from epoch ms to Date', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => null);

    expect(result.match.gameCreation).toEqual(new Date(1719072000000));
  });

  it('sums totalMinionsKilled + neutralMinionsKilled into cs', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => null);

    // First participant: 250 + 5 = 255
    expect(result.participants[0].cs).toBe(255);
    // Second participant: 180 + 8 = 188
    expect(result.participants[1].cs).toBe(188);
    // Third participant: 25 + 1 = 26
    expect(result.participants[2].cs).toBe(26);
  });

  it('maps individualPosition to lane', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => null);

    expect(result.participants[0].lane).toBe('MIDDLE');
    expect(result.participants[1].lane).toBe('TOP');
    expect(result.participants[2].lane).toBe('SUPPORT');
  });

  it('renames totalDamageDealtToChampions to totalDamageToChampions', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => null);

    expect(result.participants[0].totalDamageToChampions).toBe(18000);
    expect(result.participants[1].totalDamageToChampions).toBe(15000);
    expect(result.participants[2].totalDamageToChampions).toBe(3000);
  });

  it('resolves riotAccountId via callback and includes puuid', () => {
    const dto = createMockRiotMatchDto();
    const resolveRiotAccountId = (puuid: string) => {
      if (puuid === 'puuid-1') return 'ra-1';
      if (puuid === 'puuid-2') return 'ra-2';
      return null; // puuid-3 has no linked account
    };

    const result = mapRiotMatch(dto, resolveRiotAccountId);

    expect(result.participants[0].riotAccountId).toBe('ra-1');
    expect(result.participants[0].puuid).toBe('puuid-1');
    expect(result.participants[1].riotAccountId).toBe('ra-2');
    expect(result.participants[1].puuid).toBe('puuid-2');
    expect(result.participants[2].riotAccountId).toBeNull();
    expect(result.participants[2].puuid).toBe('puuid-3');
  });

  it('includes all required participant fields in output', () => {
    const dto = createMockRiotMatchDto();
    const result = mapRiotMatch(dto, () => 'ra-1');

    const participant = result.participants[0];
    expect(participant).toHaveProperty('riotAccountId');
    expect(participant).toHaveProperty('puuid');
    expect(participant).toHaveProperty('championId');
    expect(participant).toHaveProperty('championName');
    expect(participant).toHaveProperty('teamId');
    expect(participant).toHaveProperty('lane');
    expect(participant).toHaveProperty('win');
    expect(participant).toHaveProperty('kills');
    expect(participant).toHaveProperty('deaths');
    expect(participant).toHaveProperty('assists');
    expect(participant).toHaveProperty('cs');
    expect(participant).toHaveProperty('goldEarned');
    expect(participant).toHaveProperty('visionScore');
    expect(participant).toHaveProperty('totalDamageToChampions');
  });

  it('handles empty participants array gracefully', () => {
    const dto: RiotMatchDto = {
      metadata: { matchId: 'match-empty', participants: [] },
      info: {
        queueId: 420,
        gameCreation: 1719072000000,
        gameDuration: 0,
        gameVersion: '14.12.1.9999',
        participants: [],
      },
    };

    const result = mapRiotMatch(dto, () => 'ra-1');

    expect(result.participants).toEqual([]);
  });
});
