import pino from 'pino';
import { Client } from 'discord.js';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService } from '../logger/logger.service';
import { DiscordClientService } from './discord-client.service';

interface FakeClient {
  once: jest.Mock;
  login: jest.Mock;
  destroy: jest.Mock;
}

describe('DiscordClientService', () => {
  let lines: string[];
  let logger: LoggerService;
  let fakeClient: FakeClient;

  const makeConfig = (token: string | undefined, nodeEnv: string): AppConfigService =>
    ({ discordToken: token, nodeEnv }) as unknown as AppConfigService;

  const makeService = (config: AppConfigService): DiscordClientService =>
    new DiscordClientService(fakeClient as unknown as Client, config, logger);

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
    fakeClient = {
      once: jest.fn(),
      login: jest.fn().mockResolvedValue('token'),
      destroy: jest.fn().mockResolvedValue(undefined),
    };
  });

  it('não conecta sem token e loga aviso', async () => {
    await makeService(makeConfig(undefined, 'development')).onModuleInit();
    expect(fakeClient.login).not.toHaveBeenCalled();
    expect(lines.some((l) => l.includes('DISCORD_TOKEN ausente'))).toBe(true);
  });

  it('não conecta em ambiente de teste mesmo com token', async () => {
    await makeService(makeConfig('tok', 'test')).onModuleInit();
    expect(fakeClient.login).not.toHaveBeenCalled();
  });

  it('conecta com token fora de teste e registra handler de ready', async () => {
    await makeService(makeConfig('tok', 'development')).onModuleInit();
    expect(fakeClient.login).toHaveBeenCalledWith('tok');
    expect(fakeClient.once).toHaveBeenCalled();
  });

  it('destrói o client no shutdown', async () => {
    await makeService(makeConfig('tok', 'development')).onModuleDestroy();
    expect(fakeClient.destroy).toHaveBeenCalled();
  });
});
