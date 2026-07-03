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
});
