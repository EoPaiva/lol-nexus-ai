import { Region } from '@prisma/client';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { MatchRepository } from '../matches/match.repository';
import { MatchDiscoveryService } from './match-discovery.service';

describe('MatchDiscoveryService', () => {
  const makeMockGateway = (
    overrides: Partial<Record<'getMatchIdsByPuuid', jest.Mock>>,
  ): RiotGatewayService =>
    ({
      getMatchIdsByPuuid: jest.fn(),
      ...overrides,
    }) as unknown as RiotGatewayService;

  const makeMockMatchRepo = (
    overrides: Partial<Record<'exists', jest.Mock>>,
  ): MatchRepository =>
    ({
      exists: jest.fn(),
      ...overrides,
    }) as unknown as MatchRepository;

  it('returns only match ids that do not exist in the repository', async () => {
    const getMatchIdsByPuuid = jest.fn().mockResolvedValue(['match-1', 'match-2', 'match-3']);
    const exists = jest
      .fn()
      .mockImplementation((matchId: string) =>
        Promise.resolve(matchId === 'match-2'), // match-2 exists
      );

    const service = new MatchDiscoveryService(
      makeMockGateway({ getMatchIdsByPuuid }),
      makeMockMatchRepo({ exists }),
    );

    const result = await service.discoverNewMatchIds('puuid-1', Region.BR1);

    expect(getMatchIdsByPuuid).toHaveBeenCalledWith('puuid-1', Region.BR1);
    expect(result).toEqual(['match-1', 'match-3']);
  });

  it('returns empty array if all match ids already exist', async () => {
    const getMatchIdsByPuuid = jest.fn().mockResolvedValue(['match-1', 'match-2']);
    const exists = jest.fn().mockResolvedValue(true); // all exist

    const service = new MatchDiscoveryService(
      makeMockGateway({ getMatchIdsByPuuid }),
      makeMockMatchRepo({ exists }),
    );

    const result = await service.discoverNewMatchIds('puuid-1', Region.BR1);

    expect(result).toEqual([]);
  });

  it('returns all match ids if none exist in the repository', async () => {
    const getMatchIdsByPuuid = jest.fn().mockResolvedValue(['match-1', 'match-2', 'match-3']);
    const exists = jest.fn().mockResolvedValue(false); // none exist

    const service = new MatchDiscoveryService(
      makeMockGateway({ getMatchIdsByPuuid }),
      makeMockMatchRepo({ exists }),
    );

    const result = await service.discoverNewMatchIds('puuid-1', Region.BR1);

    expect(result).toEqual(['match-1', 'match-2', 'match-3']);
  });

  it('returns empty array when gateway returns empty list', async () => {
    const getMatchIdsByPuuid = jest.fn().mockResolvedValue([]);
    const exists = jest.fn();

    const service = new MatchDiscoveryService(
      makeMockGateway({ getMatchIdsByPuuid }),
      makeMockMatchRepo({ exists }),
    );

    const result = await service.discoverNewMatchIds('puuid-1', Region.BR1);

    expect(result).toEqual([]);
    expect(exists).not.toHaveBeenCalled();
  });
});
