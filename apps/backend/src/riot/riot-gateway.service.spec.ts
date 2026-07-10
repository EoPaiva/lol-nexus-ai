import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';
import { RiotGatewayService } from './riot-gateway.service';

describe('RiotGatewayService', () => {
  let http: { request: jest.Mock };
  let rateLimiter: { acquire: jest.Mock };
  let retry: { execute: jest.Mock };
  let circuitBreaker: { execute: jest.Mock };
  let cache: { getOrSet: jest.Mock };
  let regionRouter: RiotRegionRouter;
  let gateway: RiotGatewayService;

  beforeEach(() => {
    http = { request: jest.fn() };
    rateLimiter = { acquire: jest.fn().mockResolvedValue(undefined) };
    retry = { execute: jest.fn((fn: () => Promise<unknown>) => fn()) };
    circuitBreaker = { execute: jest.fn((fn: () => Promise<unknown>) => fn()) };
    cache = { getOrSet: jest.fn((_key: string, _ttl: number, fetcher: () => Promise<unknown>) => fetcher()) };
    regionRouter = new RiotRegionRouter();

    gateway = new RiotGatewayService(
      http as unknown as RiotHttpClient,
      rateLimiter as unknown as RiotRateLimiterService,
      retry as unknown as RiotRetryService,
      circuitBreaker as unknown as RiotCircuitBreakerService,
      cache as unknown as RiotCacheService,
      regionRouter,
    );
  });

  it('getAccountByRiotId usa o host continental, cacheia por 1h e passa pelo circuit/retry/rate-limiter', async () => {
    http.request.mockResolvedValue({ puuid: 'p1', gameName: 'Faker', tagLine: 'BR1' });

    const result = await gateway.getAccountByRiotId('Faker', 'BR1', 'BR1');

    expect(cache.getOrSet).toHaveBeenCalledWith(
      expect.stringContaining('riot:account:americas:Faker:BR1'),
      3600,
      expect.any(Function),
    );
    expect(circuitBreaker.execute).toHaveBeenCalledTimes(1);
    expect(retry.execute).toHaveBeenCalledTimes(1);
    expect(rateLimiter.acquire).toHaveBeenCalledTimes(1);
    expect(http.request).toHaveBeenCalledWith('americas', '/riot/account/v1/accounts/by-riot-id/Faker/BR1');
    expect(result).toEqual({ puuid: 'p1', gameName: 'Faker', tagLine: 'BR1' });
  });

  it('getMatchIdsByPuuid NÃO usa cache e aplica o count na query string', async () => {
    http.request.mockResolvedValue(['BR1_1', 'BR1_2']);

    const result = await gateway.getMatchIdsByPuuid('puuid-1', 'BR1', 5);

    expect(cache.getOrSet).not.toHaveBeenCalled();
    expect(http.request).toHaveBeenCalledWith('americas', '/lol/match/v5/matches/by-puuid/puuid-1/ids?count=5');
    expect(result).toEqual(['BR1_1', 'BR1_2']);
  });

  it('getMatchById cacheia por 7 dias usando o id da partida como chave', async () => {
    http.request.mockResolvedValue({ metadata: { matchId: 'BR1_1', participants: [] }, info: {} });

    await gateway.getMatchById('BR1_1', 'BR1');

    expect(cache.getOrSet).toHaveBeenCalledWith('riot:match:BR1_1', 604_800, expect.any(Function));
    expect(http.request).toHaveBeenCalledWith('americas', '/lol/match/v5/matches/BR1_1');
  });

  it('getLeagueEntriesByPuuid usa platformHost (não continentalHost) e passa pelo guarded', async () => {
    http.request.mockResolvedValue([
      { queueType: 'RANKED_SOLO_5x5', tier: 'DIAMOND', rank: 'I', leaguePoints: 75, wins: 100, losses: 50 },
    ]);

    const result = await gateway.getLeagueEntriesByPuuid('puuid-1', 'BR1');

    expect(cache.getOrSet).not.toHaveBeenCalled();
    expect(http.request).toHaveBeenCalledWith('br1', '/lol/league/v4/entries/by-puuid/puuid-1');
    expect(circuitBreaker.execute).toHaveBeenCalledTimes(1);
    expect(retry.execute).toHaveBeenCalledTimes(1);
    expect(rateLimiter.acquire).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      { queueType: 'RANKED_SOLO_5x5', tier: 'DIAMOND', rank: 'I', leaguePoints: 75, wins: 100, losses: 50 },
    ]);
  });

  it('getLeagueEntriesByPuuid retorna array vazio quando não há entries', async () => {
    http.request.mockResolvedValue([]);

    const result = await gateway.getLeagueEntriesByPuuid('puuid-2', 'EUW1');

    expect(http.request).toHaveBeenCalledWith('euw1', '/lol/league/v4/entries/by-puuid/puuid-2');
    expect(result).toEqual([]);
  });

  it('getMatchTimeline cacheia por 7 dias usando o id da partida como chave', async () => {
    http.request.mockResolvedValue({
      metadata: { matchId: 'BR1_1', participants: ['puuid1', 'puuid2'] },
      info: { frameInterval: 60000, frames: [] },
    });

    await gateway.getMatchTimeline('BR1_1', 'BR1');

    expect(cache.getOrSet).toHaveBeenCalledWith('riot:timeline:BR1_1', 604_800, expect.any(Function));
    expect(http.request).toHaveBeenCalledWith('americas', '/lol/match/v5/matches/BR1_1/timeline');
  });
});
