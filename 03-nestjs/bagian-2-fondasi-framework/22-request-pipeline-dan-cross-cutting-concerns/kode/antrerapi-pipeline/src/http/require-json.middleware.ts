// File: antrerapi-pipeline/src/http/require-json.middleware.ts
import { UnsupportedMediaTypeException } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';

const WRITE_METHODS = ['POST', 'PUT', 'PATCH'];

// Mewajibkan JSON membuat request tulis lintas origin selalu melewati preflight.
export function requireJsonContentType(
  req: IncomingMessage,
  _res: ServerResponse,
  next: () => void,
): void {
  const mediaType = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (WRITE_METHODS.includes(req.method ?? '') && mediaType !== 'application/json') {
    throw new UnsupportedMediaTypeException('Content-Type harus application/json.');
  }
  next();
}
