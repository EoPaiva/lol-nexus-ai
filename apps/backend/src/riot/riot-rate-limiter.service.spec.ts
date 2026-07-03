import Redis from 'ioredis';
import { RiotRateLimiterService } from './riot-rate-limiter.service';

describe('RiotRateLimiterService', () => {
  const makeRedis = (incr: jest.Mock, expire: jest.Mock, pttl: jest.Mock): Redis =>
    ({ incr, expire, pttl }) as unknown as Redis;

  it('resolve sem dormir quando as duas janelas estão dentro do limite', async () => {
    const incr = jest.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(10);
    const expire = jest.fn();
    const pttl = jest.fn();
    const sleep = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, pttl), sleep);

    await service.acquire();

    expect(sleep).not.toHaveBeenCalled();
  });

  it('chama expire apenas quando é a primeira requisição da janela (count === 1)', async () => {
    const incr = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    const expire = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, jest.fn()), jest.fn());

    await service.acquire();

    expect(expire).toHaveBeenCalledWith('riot:ratelimit:app:1s', 1);
    expect(expire).toHaveBeenCalledWith('riot:ratelimit:app:120s', 120);
  });

  it('não chama expire quando a janela já estava aberta (count > 1)', async () => {
    const incr = jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(3);
    const expire = jest.fn();
    const service = new RiotRateLimiterService(makeRedis(incr, expire, jest.fn()), jest.fn());

    await service.acquire();

    expect(expire).not.toHaveBeenCalled();
  });

  it('aguarda o PTTL da janela de 1s quando o limite de 20 é excedido, depois segue', async () => {
    const incr = jest
      .fn()
      .mockResolvedValueOnce(21) // 1ª checagem da janela de 1s: estourou
      .mockResolvedValueOnce(5) // retry da janela de 1s: ok
      .mockResolvedValueOnce(10); // janela de 120s: ok
    const pttl = jest.fn().mockResolvedValueOnce(400);
    const sleep = jest.fn().mockResolvedValue(undefined);
    const service = new RiotRateLimiterService(makeRedis(incr, jest.fn(), pttl), sleep);

    await service.acquire();

    expect(sleep).toHaveBeenCalledWith(400);
  });

  it('aguarda o PTTL da janela de 120s quando o limite de 100 é excedido', async () => {
    const incr = jest
      .fn()
      .mockResolvedValueOnce(5) // janela de 1s: ok
      .mockResolvedValueOnce(101) // 1ª checagem da janela de 120s: estourou
      .mockResolvedValueOnce(10); // retry da janela de 120s: ok
    const pttl = jest.fn().mockResolvedValueOnce(5000);
    const sleep = jest.fn().mockResolvedValue(undefined);
    const service = new RiotRateLimiterService(makeRedis(incr, jest.fn(), pttl), sleep);

    await service.acquire();

    expect(sleep).toHaveBeenCalledWith(5000);
  });
});
