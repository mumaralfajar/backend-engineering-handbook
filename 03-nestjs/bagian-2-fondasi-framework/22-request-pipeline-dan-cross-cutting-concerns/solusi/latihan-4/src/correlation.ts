// File: latihan-4/src/correlation.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const correlation = new AsyncLocalStorage<{ requestId: string }>();

// Middleware: membuka konteks dari X-Request-Id, atau membuat ID baru bila tidak aman.
export function openCorrelation(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(incoming)
      ? incoming
      : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  correlation.run({ requestId }, () => next());
}

// Dipakai saat memanggil service lain agar ID yang sama diteruskan.
export function outgoingHeaders(): Record<string, string> {
  const store = correlation.getStore();
  return store ? { 'X-Request-Id': store.requestId } : {};
}
