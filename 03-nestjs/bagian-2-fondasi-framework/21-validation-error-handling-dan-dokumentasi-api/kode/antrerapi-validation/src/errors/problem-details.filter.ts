// File: antrerapi-validation/src/errors/problem-details.filter.ts
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
} from '@nestjs/common';
import {
  DomainProblemException,
  type ProblemDetails,
  ValidationProblemException,
} from './problem-details.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  nowIso(): string;
}

export const SYSTEM_CLOCK: Clock = {
  nowIso: () => new Date().toISOString(),
};

interface HttpRequestLike {
  url: string;
}

interface HttpResponseLike {
  status(code: number): HttpResponseLike;
  setHeader(name: string, value: string): unknown;
  json(body: unknown): unknown;
}

@Catch()
export class ProblemDetailsExceptionFilter implements ExceptionFilter {
  private readonly clock: Clock;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<HttpRequestLike>();
    const response = ctx.getResponse<HttpResponseLike>();

    const problem = this.toProblemDetails(exception, request.url);
    response.setHeader('Content-Type', 'application/problem+json');
    response.status(problem.status).json(problem);
  }

  private toProblemDetails(exception: unknown, instance: string): ProblemDetails {
    const timestamp = this.clock.nowIso();

    if (exception instanceof ValidationProblemException) {
      return {
        type: 'https://errors.antrerapi.id/validation-failed',
        title: 'Validasi input gagal',
        status: HttpStatus.BAD_REQUEST,
        detail: exception.message,
        instance,
        errorCode: 'VALIDATION_FAILED',
        timestamp,
        errors: exception.errors,
      };
    }

    if (exception instanceof DomainProblemException) {
      const status = exception.getStatus();
      return {
        type: `https://errors.antrerapi.id/${exception.errorCode.toLowerCase()}`,
        title: resolveDomainTitle(status),
        status,
        detail: exception.message,
        instance,
        errorCode: exception.errorCode,
        timestamp,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const errors = extractValidationPipeErrors(rawResponse);

      return {
        type: `https://errors.antrerapi.id/http-${status}`,
        title: status === 400 ? 'Validasi atau permintaan tidak valid' : 'Kesalahan permintaan HTTP',
        status,
        detail: errors
          ? 'Validasi DTO class-validator gagal.'
          : resolveHttpMessage(rawResponse, exception.message),
        instance,
        timestamp,
        ...(errors ? { errors } : {}),
      };
    }

    // Error tak terduga disanitasi agar stack trace maupun koneksi DB internal tidak bocor.
    return {
      type: 'https://errors.antrerapi.id/internal-error',
      title: 'Kesalahan internal server',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: 'Terjadi kegagalan internal pada layanan AntreRapi.',
      instance,
      errorCode: 'INTERNAL_ERROR',
      timestamp,
    };
  }
}

function resolveDomainTitle(status: number): string {
  switch (status) {
    case HttpStatus.NOT_FOUND:
      return 'Data booking tidak ditemukan';
    case HttpStatus.CONFLICT:
      return 'Konflik jadwal booking';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'Pelanggaran aturan operasional tenant';
    default:
      return 'Pelanggaran aturan bisnis';
  }
}

function extractValidationPipeErrors(
  rawResponse: string | object,
): Record<string, string[]> | undefined {
  if (typeof rawResponse !== 'object' || rawResponse === null || !('message' in rawResponse)) {
    return undefined;
  }
  const msg = (rawResponse as { message: unknown }).message;
  if (typeof msg === 'object' && msg !== null && !Array.isArray(msg)) {
    return msg as Record<string, string[]>;
  }
  if (Array.isArray(msg)) {
    return { body: msg.map(String) };
  }
  return undefined;
}

function resolveHttpMessage(rawResponse: string | object, fallback: string): string {
  if (typeof rawResponse === 'string') {
    return rawResponse;
  }
  if ('message' in rawResponse && typeof (rawResponse as { message: unknown }).message === 'string') {
    return (rawResponse as { message: string }).message;
  }
  return fallback;
}
