// File: antrerapi-pipeline/src/context/request-context.middleware.ts
import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PinoLogger } from 'nestjs-pino';
import { requestStorage } from './request-context.js';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  private readonly logger: PinoLogger;

  constructor(@Inject(PinoLogger) logger: PinoLogger) {
    this.logger = logger;
  }

  use(req: IncomingMessage, _res: ServerResponse, next: () => void): void {
    const requestId = String(req.id);
    // Semua log selama request ini membawa field requestId.
    this.logger.assign({ requestId });
    requestStorage.run({ requestId }, () => next());
  }
}
