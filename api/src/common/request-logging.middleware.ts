import { randomUUID } from 'node:crypto';

import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Assigns a request id (echoed in the response and in error bodies) and logs one line per request. */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(
    request: Request & { id?: string },
    response: Response,
    next: NextFunction,
  ) {
    const incoming = request.headers['x-request-id'];
    request.id =
      typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming)
        ? incoming
        : randomUUID();
    response.setHeader('x-request-id', request.id);

    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      this.logger.log({
        requestId: request.id,
        method: request.method,
        // Path only: query strings can carry filters or tokens.
        path: request.path,
        status: response.statusCode,
        durationMs: Math.round(durationMs),
      });
    });
    next();
  }
}
