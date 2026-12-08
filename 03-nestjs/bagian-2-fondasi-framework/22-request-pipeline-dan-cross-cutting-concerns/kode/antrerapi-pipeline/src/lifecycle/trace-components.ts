// File: antrerapi-pipeline/src/lifecycle/trace-components.ts
import {
  type ArgumentMetadata,
  type ArgumentsHost,
  type CallHandler,
  type CanActivate,
  Catch,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  type NestInterceptor,
  type PipeTransform,
} from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { type Observable, tap } from 'rxjs';
import { step, trace } from './trace.js';

export function traceMiddleware(label: string) {
  return (req: IncomingMessage, _res: ServerResponse, next: () => void): void => {
    step(`middleware:${label}`, req.headers);
    next();
  };
}

export function traceGuard(label: string): CanActivate {
  return {
    canActivate(context: ExecutionContext): boolean {
      const request = context.switchToHttp().getRequest<IncomingMessage>();
      step(`guard:${label}`, request.headers);
      return true;
    },
  };
}

export function traceInterceptor(label: string): NestInterceptor {
  return {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
      const request = context.switchToHttp().getRequest<IncomingMessage>();
      step(`interceptor:${label}:before`, request.headers);
      return next.handle().pipe(
        tap({
          next: () => trace.push(`interceptor:${label}:after`),
          error: () => trace.push(`interceptor:${label}:error`),
        }),
      );
    },
  };
}

// Pipe tidak menerima request, jadi pemicu gagalnya dibaca dari nilai argumen.
export function tracePipe(label: string): PipeTransform {
  return {
    transform(value: unknown, metadata: ArgumentMetadata): unknown {
      const entry = `pipe:${label}:${metadata.type}`;
      trace.push(entry);
      if (value === `fail-${label}`) {
        throw new HttpException(`gagal di ${entry}`, 400);
      }
      return value;
    },
  };
}

interface JsonResponse {
  status(code: number): JsonResponse;
  json(body: unknown): unknown;
}

@Catch()
export class TraceFilter implements ExceptionFilter {
  private readonly label: string;

  constructor(label: string) {
    this.label = label;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    trace.push(`filter:${this.label}`);
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    host.switchToHttp().getResponse<JsonResponse>().status(status).json({ filter: this.label });
  }
}
