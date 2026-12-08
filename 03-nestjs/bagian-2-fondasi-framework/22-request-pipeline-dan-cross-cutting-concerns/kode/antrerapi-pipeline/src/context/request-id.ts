// File: antrerapi-pipeline/src/context/request-id.ts
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REQUEST_ID_HEADER = 'X-Request-Id';

// Header dari client tidak dipercaya mentah-mentah: panjang dan karakternya dibatasi.
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

export function resolveRequestId(incoming: string | string[] | undefined): string {
  return typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
    ? incoming
    : randomUUID();
}

// Middleware fungsi biasa agar bisa dipasang lewat app.use(), sebelum body parser dan CORS.
export function assignRequestId(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const requestId = resolveRequestId(req.headers['x-request-id']);
  // pino-http memakai req.id yang sudah ada alih-alih membuat nomor sendiri.
  req.id = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
