import { AppConfigService } from '../config/app-config.service';
import { RiotApiError } from './riot-api.error';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotFetch } from './riot.constants';

describe('RiotHttpClient', () => {
  const makeConfig = (riotApiKey: string | undefined): AppConfigService =>
    ({ riotApiKey }) as unknown as AppConfigService;

  const jsonResponse = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
    ({
      ok: (init.status ?? 200) < 300,
      status: init.status ?? 200,
      headers: { get: (name: string) => init.headers?.[name.toLowerCase()] ?? null },
      json: () => Promise.resolve(body),
    }) as unknown as Response;

  it('monta a URL com o host de roteamento e o header X-Riot-Token', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ ok: true }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as RiotFetch);

    await client.request('br1', '/lol/some/path');

    expect(fetchFn).toHaveBeenCalledWith(
      'https://br1.api.riotgames.com/lol/some/path',
      expect.objectContaining({ headers: { 'X-Riot-Token': 'RGAPI-teste' } }),
    );
  });

  it('retorna o corpo desserializado em respostas 2xx', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ puuid: 'abc' }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as RiotFetch);

    const result = await client.request<{ puuid: string }>('americas', '/riot/account/v1/x');

    expect(result).toEqual({ puuid: 'abc' });
  });

  it('lança RiotApiError com status em respostas não-2xx', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({}, { status: 404 }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({ status: 404 });
  });

  it('popula retryAfterSeconds a partir do header retry-after', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue(jsonResponse({}, { status: 429, headers: { 'retry-after': '3' } }));
    const client = new RiotHttpClient(makeConfig('RGAPI-teste'), fetchFn as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 3,
    });
  });

  it('lança RiotApiError com status 0 sem chamar fetch quando a chave não está configurada', async () => {
    const fetchFn = jest.fn();
    const client = new RiotHttpClient(makeConfig(undefined), fetchFn as RiotFetch);

    await expect(client.request('br1', '/x')).rejects.toMatchObject({ status: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('RiotApiError é instância de Error com name RiotApiError', () => {
    const err = new RiotApiError('falhou', 500);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('RiotApiError');
  });
});
