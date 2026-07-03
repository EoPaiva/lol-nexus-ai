import pino from 'pino';
import { LoggerService } from '../logger/logger.service';
import { RiotApiError } from './riot-api.error';
import { RiotRetryService } from './riot-retry.service';

describe('RiotRetryService', () => {
  let sleep: jest.Mock;
  let logger: LoggerService;
  let service: RiotRetryService;

  beforeEach(() => {
    sleep = jest.fn().mockResolvedValue(undefined);
    logger = new LoggerService(pino({ level: 'debug' }, { write: () => undefined }));
    service = new RiotRetryService(sleep, logger);
  });

  it('retorna o resultado sem retentar quando a primeira tentativa é bem-sucedida', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retenta em 429 honrando retryAfterSeconds em milissegundos', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new RiotApiError('rate limit', 429, 2))
      .mockResolvedValueOnce('ok');

    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('retenta em 5xx com backoff exponencial quando não há retry-after', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new RiotApiError('erro servidor', 503))
      .mockRejectedValueOnce(new RiotApiError('erro servidor', 503))
      .mockResolvedValueOnce('ok');

    await expect(service.execute(fn)).resolves.toBe('ok');
    expect(sleep).toHaveBeenNthCalledWith(1, 500);
    expect(sleep).toHaveBeenNthCalledWith(2, 1000);
  });

  it('desiste após o máximo de tentativas e relança o último erro', async () => {
    const err = new RiotApiError('erro servidor', 503);
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('não retenta em erro não retentável (ex.: 404) e relança imediatamente', async () => {
    const err = new RiotApiError('não encontrado', 404);
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('relança imediatamente erros que não são RiotApiError', async () => {
    const err = new Error('erro genérico');
    const fn = jest.fn().mockRejectedValue(err);

    await expect(service.execute(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
