// File: antrerapi-pipeline/src/logging/logger-options.ts
import type { Options } from 'pino-http';

interface SerializedRequest {
  id: unknown;
  method: string;
  url: string;
  headers: Record<string, unknown>;
}

// Daftar header yang boleh masuk log. Tiga yang terakhir hanya menandai kehadirannya
// karena nilainya disensor. x-request-id tidak perlu: nilai yang lolos validasi ada di req.id.
const LOGGED_HEADERS = [
  'host',
  'user-agent',
  'content-type',
  'content-length',
  'origin',
  'x-tenant',
  'authorization',
  'cookie',
  'x-api-key',
];

// Nilai header dan path berasal dari client, jadi panjangnya dibatasi.
const MAX_LOGGED_LENGTH = 200;

function pickHeaders(headers: Record<string, unknown>): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const name of LOGGED_HEADERS) {
    const value = headers[name];
    if (value !== undefined) {
      picked[name] = String(value).slice(0, MAX_LOGGED_LENGTH);
    }
  }
  return picked;
}

export function buildPinoOptions(level: string): Options {
  return {
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-api-key"]',
        'res.headers["set-cookie"]',
      ],
      censor: '[REDACTED]',
    },
    serializers: {
      // Query string sering memuat nomor telepon atau token, jadi hanya path yang dicatat.
      req: (req: SerializedRequest) => ({
        id: req.id,
        method: req.method,
        url: req.url.split('?')[0]?.slice(0, MAX_LOGGED_LENGTH),
        headers: pickHeaders(req.headers),
      }),
    },
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) {
        return 'error';
      }
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
  };
}
