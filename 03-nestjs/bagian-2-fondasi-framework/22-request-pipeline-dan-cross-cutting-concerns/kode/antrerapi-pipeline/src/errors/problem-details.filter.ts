// File: antrerapi-pipeline/src/errors/problem-details.filter.ts
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';

interface ProblemResponse {
  err?: unknown;
  status(code: number): ProblemResponse;
  setHeader(name: string, value: string): unknown;
  json(body: unknown): unknown;
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<IncomingMessage & { url: string; method: string }>();
    const response = http.getResponse<ProblemResponse>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const detail =
      exception instanceof HttpException && status < 500
        ? exception.message
        : 'Terjadi kegagalan internal pada layanan AntreRapi.';

    if (status >= 500) {
      // pino-http menaruh res.err di log penutup request, lengkap dengan stack.
      response.err = exception;
    }
    // Penolakan sebelum middleware Pino (body parser, path dengan encoding rusak)
    // tidak punya log penutup, jadi dicatat di sini.
    if (!Object.hasOwn(request, 'log')) {
      const path = request.url.split('?')[0]?.slice(0, 200);
      this.logger.warn(
        { requestId: request.id, method: request.method, path, status },
        'request ditolak sebelum pipeline',
      );
    }

    response.setHeader('Content-Type', 'application/problem+json');
    response.status(status).json({
      type: 'about:blank',
      title: HttpStatus[status],
      status,
      detail,
      instance: request.url.split('?')[0],
      requestId: request.id,
    });
  }
}
