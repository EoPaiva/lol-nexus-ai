import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { correlationStorage } from './correlation.storage';

const MAX_CORRELATION_ID_LENGTH = 128;

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header('x-correlation-id');
    const isValid =
      incoming !== undefined && incoming.length > 0 && incoming.length <= MAX_CORRELATION_ID_LENGTH;
    const correlationId = isValid ? incoming : randomUUID();
    res.setHeader('x-correlation-id', correlationId);
    correlationStorage.run({ correlationId }, () => next());
  }
}
