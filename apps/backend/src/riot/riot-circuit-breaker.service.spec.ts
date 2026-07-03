import pino from 'pino';
import { LoggerService } from '../logger/logger.service';
import { CircuitState, RiotCircuitBreakerService, RiotCircuitOpenError } from './riot-circuit-breaker.service';

describe('RiotCircuitBreakerService', () => {
  let now: number;
  let logger: LoggerService;
  let service: RiotCircuitBreakerService;

  beforeEach(() => {
    now = 0;
    logger = new LoggerService(pino({ level: 'debug' }, { write: () => undefined }));
    service = new RiotCircuitBreakerService(() => now, logger);
  });

  it('começa fechado e executa normalmente', async () => {
    expect(service.currentState).toBe(CircuitState.Closed);
    await expect(service.execute(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('abre após 5 falhas consecutivas', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    expect(service.currentState).toBe(CircuitState.Open);
  });

  it('rejeita imediatamente com RiotCircuitOpenError enquanto aberto, sem chamar fn', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    const fn = jest.fn();
    await expect(service.execute(fn)).rejects.toThrow(RiotCircuitOpenError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('vira half-open após o timeout e fecha em caso de sucesso', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    now += 30_001;
    await expect(service.execute(() => Promise.resolve('recuperou'))).resolves.toBe('recuperou');
    expect(service.currentState).toBe(CircuitState.Closed);
  });

  it('reabre imediatamente se a chamada half-open falhar', async () => {
    const fail = (): Promise<never> => Promise.reject(new Error('falhou'));
    for (let i = 0; i < 5; i += 1) {
      await expect(service.execute(fail)).rejects.toThrow('falhou');
    }
    now += 30_001;
    await expect(service.execute(fail)).rejects.toThrow('falhou');
    expect(service.currentState).toBe(CircuitState.Open);
  });
});
