import pino from 'pino';
import { LoggerService } from './logger.service';
import { NestLoggerAdapter } from './nest-logger.adapter';

interface LogLine {
  level: number;
  msg: string;
  context?: string;
  trace?: string;
}

describe('NestLoggerAdapter', () => {
  let lines: string[];
  let adapter: NestLoggerAdapter;

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    adapter = new NestLoggerAdapter(new LoggerService(pino({ level: 'debug' }, stream)));
  });

  const lastLine = (): LogLine => JSON.parse(lines[lines.length - 1]) as LogLine;

  it('encaminha log() como info com contexto', () => {
    adapter.log('aplicação pronta', 'NestApplication');
    const entry = lastLine();
    expect(entry.msg).toBe('aplicação pronta');
    expect(entry.context).toBe('NestApplication');
    expect(entry.level).toBe(30);
  });

  it('encaminha error() com stack trace no campo trace', () => {
    adapter.error('falhou', 'Error: falhou\n  at x.ts:1', 'ExceptionsHandler');
    const entry = lastLine();
    expect(entry.level).toBe(50);
    expect(entry.trace).toContain('x.ts:1');
    expect(entry.context).toBe('ExceptionsHandler');
  });

  it('serializa mensagens não-string sem lançar', () => {
    adapter.warn({ objeto: true }, 'Ctx');
    expect(lastLine().msg).toBe('{"objeto":true}');
  });

  it('cobre debug, verbose e fatal', () => {
    adapter.debug('d');
    adapter.verbose('v');
    adapter.fatal('f');
    expect(lines).toHaveLength(3);
  });
});
