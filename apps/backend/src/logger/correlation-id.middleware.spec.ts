import { Request, Response } from 'express';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { correlationStorage } from './correlation.storage';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('CorrelationIdMiddleware', () => {
  let middleware: CorrelationIdMiddleware;

  beforeEach(() => {
    middleware = new CorrelationIdMiddleware();
  });

  const createReq = (correlationId?: string): Request => {
    const headers: Record<string, string> = {};
    if (correlationId !== undefined) {
      headers['x-correlation-id'] = correlationId;
    }
    return {
      header: (name: string) => headers[name.toLowerCase()],
    } as unknown as Request;
  };

  const createRes = (): { res: Response; setHeader: jest.Mock } => {
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;
    return { res, setHeader };
  };

  it('reaproveita o x-correlation-id recebido no header', () => {
    const incomingId = 'incoming-correlation-id';
    const req = createReq(incomingId);
    const { res, setHeader } = createRes();
    let storedCorrelationId: string | undefined;
    const next = jest.fn(() => {
      storedCorrelationId = correlationStorage.getStore()?.correlationId;
    });

    middleware.use(req, res, next);

    expect(storedCorrelationId).toBe(incomingId);
    expect(setHeader).toHaveBeenCalledWith('x-correlation-id', incomingId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('gera um novo correlationId em formato UUID quando o header está ausente', () => {
    const req = createReq();
    const { res, setHeader } = createRes();
    let storedCorrelationId: string | undefined;
    const next = jest.fn(() => {
      storedCorrelationId = correlationStorage.getStore()?.correlationId;
    });

    middleware.use(req, res, next);

    expect(storedCorrelationId).toBeDefined();
    expect(storedCorrelationId).toMatch(UUID_REGEX);
    expect(setHeader).toHaveBeenCalledWith('x-correlation-id', storedCorrelationId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('descarta header acima de 128 caracteres e gera UUID novo', () => {
    const longId = 'a'.repeat(200);
    let stored: string | undefined;
    const req = { header: () => longId } as unknown as Request;
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;
    middleware.use(req, res, () => {
      stored = correlationStorage.getStore()?.correlationId;
    });
    expect(stored).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(stored).not.toBe(longId);
  });
});
