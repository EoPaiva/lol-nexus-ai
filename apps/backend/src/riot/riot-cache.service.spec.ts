import Redis from 'ioredis';
import { RiotCacheService } from './riot-cache.service';

describe('RiotCacheService', () => {
  const makeRedis = (get: jest.Mock, set: jest.Mock): Redis =>
    ({ get, set }) as unknown as Redis;

  it('retorna o valor em cache sem chamar o fetcher', async () => {
    const get = jest.fn().mockResolvedValue(JSON.stringify({ puuid: 'abc' }));
    const set = jest.fn();
    const service = new RiotCacheService(makeRedis(get, set));
    const fetcher = jest.fn();

    const result = await service.getOrSet('key', 60, fetcher);

    expect(result).toEqual({ puuid: 'abc' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('em miss chama o fetcher e grava no cache com o TTL informado', async () => {
    const get = jest.fn().mockResolvedValue(null);
    const set = jest.fn().mockResolvedValue('OK');
    const service = new RiotCacheService(makeRedis(get, set));
    const fetcher = jest.fn().mockResolvedValue({ puuid: 'novo' });

    const result = await service.getOrSet('key', 120, fetcher);

    expect(result).toEqual({ puuid: 'novo' });
    expect(set).toHaveBeenCalledWith(
      'key',
      JSON.stringify({ puuid: 'novo' }),
      'EX',
      120,
    );
  });
});
