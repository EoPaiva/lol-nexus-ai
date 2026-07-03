import { Inject, Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { RiotApiError } from './riot-api.error';
import { RIOT_FETCH, RiotFetch } from './riot.constants';

@Injectable()
export class RiotHttpClient {
  constructor(
    private readonly config: AppConfigService,
    @Inject(RIOT_FETCH) private readonly fetchFn: RiotFetch,
  ) {}

  async request<T>(routingHost: string, path: string): Promise<T> {
    const apiKey = this.config.riotApiKey;
    if (apiKey === undefined) {
      throw new RiotApiError('RIOT_API_KEY não configurada', 0);
    }

    const response = await this.fetchFn(`https://${routingHost}.api.riotgames.com${path}`, {
      headers: { 'X-Riot-Token': apiKey },
    });

    if (!response.ok) {
      const retryAfterHeader = response.headers.get('retry-after');
      const retryAfterSeconds = retryAfterHeader !== null ? Number(retryAfterHeader) : undefined;
      throw new RiotApiError(`Riot API retornou ${response.status}`, response.status, retryAfterSeconds);
    }

    return (await response.json()) as T;
  }
}
