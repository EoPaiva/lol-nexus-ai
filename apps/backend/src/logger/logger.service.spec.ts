import pino from 'pino';
import { LoggerService } from './logger.service';
import { correlationStorage } from './correlation.storage';

interface LogLine {
  level: number;
  msg: string;
  context?: string;
  correlationId?: string;
  extra?: string;
}

describe('LoggerService', () => {
  let lines: string[];
  let logger: LoggerService;

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug', serializers: { err: pino.stdSerializers.err } }, stream));
  });

  const lastLine = (): LogLine => JSON.parse(lines[lines.length - 1]) as LogLine;

  it('emite JSON estruturado com contexto e metadados', () => {
    logger.info('partida importada', 'MatchImporter', { extra: 'BR1_123' });
    const entry = lastLine();
    expect(entry.msg).toBe('partida importada');
    expect(entry.context).toBe('MatchImporter');
    expect(entry.extra).toBe('BR1_123');
  });

  it('inclui o correlationId ativo', () => {
    correlationStorage.run({ correlationId: 'abc-123' }, () => {
      logger.warn('cache frio');
    });
    expect(lastLine().correlationId).toBe('abc-123');
  });

  it('suporta todos os níveis', () => {
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    logger.fatal('f');
    expect(lines).toHaveLength(5);
  });

  it('emite o nível numérico correto do pino para cada método', () => {
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    logger.fatal('f');

    const levels = lines.map((line) => (JSON.parse(line) as LogLine).level);
    expect(levels).toEqual([20, 30, 40, 50, 60]);
  });

  it('meta não sobrescreve context nem correlationId', () => {
    correlationStorage.run({ correlationId: 'real-id' }, () => {
      logger.info('msg', 'RealCtx', { correlationId: 'falso', context: 'falso' });
    });
    const entry = lastLine();
    expect(entry.correlationId).toBe('real-id');
    expect(entry.context).toBe('RealCtx');
  });

  it('preserva context vindo do meta quando o parâmetro é omitido', () => {
    logger.info('msg', undefined, { context: 'DoMeta' });
    expect(lastLine().context).toBe('DoMeta');
  });

  it('serializa meta.err como objeto com message e stack', () => {
    logger.error('falha', 'Ctx', { err: new Error('boom') });
    const raw = JSON.parse(lines[lines.length - 1]) as { err?: { message: string; stack?: string } };
    expect(raw.err?.message).toBe('boom');
    expect(raw.err?.stack).toBeDefined();
  });
});
